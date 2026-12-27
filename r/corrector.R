# corrector.R
#
# Corrige un script de R: lo ejecuta en un entorno aislado, ejecuta también la
# solución de referencia y compara lo que ha quedado en cada uno.
#
# Lo usan la web (con webR, en el navegador) y pruebas/prueba.R (con R normal).
# Se carga dentro de un entorno propio para no mezclarse con el código del alumno:
#
#   EQE <- new.env(parent = globalenv())
#   sys.source("r/corrector.R", envir = EQE)
#   EQE$prepara_datos("datos")
#   EQE$corrige(codigo, plantilla, solucion, comprueba)

ESTADO <- new.env()
ESTADO$graficos <- list()
ESTADO$carpeta <- "normal"
ESTADO$raiz <- tempdir()
ESTADO$tablas <- list(normal = list(), variante = list())
ESTADO$elegido <- ""      # lo que devuelve file.choose()

LIMITE <- 5          # segundos que puede durar el script del alumno
MAX_LINEAS <- 300    # líneas de consola que se devuelven como mucho


# ---- Textos ----------------------------------------------------------------

num_txt <- function(x) {
  vapply(as.vector(x), function(v) {
    if (is.nan(v)) return("NaN")
    if (is.na(v)) return("NA")
    if (is.infinite(v)) return(if (v > 0) "Inf" else "-Inf")
    raro <- v != 0 && (abs(v) >= 1e12 || abs(v) < 1e-5)
    format(signif(v, 7), scientific = raro, trim = TRUE, drop0trailing = TRUE)
  }, "", USE.NAMES = FALSE)
}

valor_txt <- function(x, max = 6) {
  if (is.null(x)) return("NULL")
  if (is.function(x)) return("una función")
  if (is.data.frame(x)) return(sprintf("una tabla de %d filas y %d columnas", nrow(x), ncol(x)))
  if (is.list(x)) return(sprintf("una lista de %d elementos", length(x)))
  n <- length(x)
  if (n == 0) return("un vector vacío")
  y <- as.vector(utils::head(if (is.factor(x)) as.character(x) else as.vector(x), max))
  t <- if (is.character(y)) paste0('"', y, '"') else if (is.numeric(y)) num_txt(y) else as.character(y)
  paste0(paste(t, collapse = ", "), if (n > max) ", …")
}

tipo_txt <- function(x) {
  if (is.null(x)) return("NULL")
  if (is.function(x)) return("una función")
  if (is.data.frame(x)) return("una tabla")
  if (is.factor(x)) return("un factor")
  if (is.list(x)) return("una lista")
  if (is.character(x)) return("texto")
  if (is.logical(x)) return("lógico (TRUE/FALSE)")
  if (is.numeric(x)) return("numérico")
  class(x)[1]
}

cuantos <- function(n) if (n == 1) "1 elemento" else paste(n, "elementos")


# ---- Comparar valores --------------------------------------------------------

iguales <- function(a, b, tol = 1e-6) {
  if (is.function(b)) return(is.function(a))
  if (is.null(b)) return(is.null(a))
  if (is.data.frame(b)) {
    if (!is.data.frame(a) || nrow(a) != nrow(b) || !setequal(names(a), names(b))) return(FALSE)
    return(all(vapply(names(b), function(n) iguales(a[[n]], b[[n]], tol), NA)))
  }
  if (is.factor(b)) {
    return(is.factor(a) && identical(as.character(a), as.character(b)) &&
             identical(levels(a), levels(b)) && is.ordered(a) == is.ordered(b))
  }
  if (is.list(b)) {
    if (!is.list(a) || length(a) != length(b)) return(FALSE)
    return(all(unlist(Map(function(x, y) iguales(x, y, tol), unname(a), unname(b)))))
  }
  if (is.factor(a) || is.list(a) || is.function(a) || is.null(a)) return(FALSE)
  if (length(a) != length(b)) return(FALSE)
  if (length(dim(b)) > 1 && (!identical(dim(a), dim(b)) || !identical(unname(dimnames(a)), unname(dimnames(b))))) return(FALSE)
  if (!is.null(names(a)) && !is.null(names(b)) && !identical(names(a), names(b))) return(FALSE)
  if (is.logical(b) && !all(is.na(b))) return(is.logical(a) && identical(as.vector(a), as.vector(b)))
  if (is.character(b)) return(is.character(a) && identical(unname(as.vector(a)), unname(as.vector(b))))
  if (is.numeric(b) || is.logical(b)) {
    if (!is.numeric(a) && !(is.logical(a) && all(is.na(a)))) return(FALSE)
    x <- as.numeric(a); y <- as.numeric(b)
    if (!identical(is.na(x), is.na(y))) return(FALSE)
    s <- !is.na(y)
    inf <- s & (is.infinite(x) | is.infinite(y))
    if (!identical(x[inf], y[inf])) return(FALSE)
    s <- s & !inf
    return(all(abs(x[s] - y[s]) <= tol * pmax(1, abs(y[s]))))
  }
  isTRUE(all.equal(a, b))
}

# Explica en una frase en qué se diferencia `a` (alumno) de `b` (solución).
explica <- function(nombre, a, b) {
  n <- sprintf("`%s`", nombre)
  if (is.function(b)) return(paste(n, "debería ser una función."))
  if (is.data.frame(b)) {
    if (!is.data.frame(a)) return(sprintf("%s es %s y debería ser una tabla (data frame).", n, tipo_txt(a)))
    faltan <- setdiff(names(b), names(a))
    if (length(faltan)) return(sprintf("A la tabla %s le falta la columna `%s`.", n, faltan[1]))
    sobran <- setdiff(names(a), names(b))
    if (length(sobran)) return(sprintf("A la tabla %s le sobra la columna `%s`.", n, sobran[1]))
    if (nrow(a) != nrow(b)) return(sprintf("La tabla %s tiene %d filas y debería tener %d.", n, nrow(a), nrow(b)))
    mal <- names(b)[!vapply(names(b), function(k) iguales(a[[k]], b[[k]]), NA)]
    return(sprintf("En la tabla %s hay valores que no coinciden en la columna `%s`.", n, mal[1]))
  }
  if (is.factor(b)) {
    if (!is.factor(a)) return(sprintf("%s es %s y debería ser un factor: usa factor().", n, tipo_txt(a)))
    if (is.ordered(b) && !is.ordered(a)) return(paste(n, "es un factor nominal y aquí hay un orden: indica levels y añade ordered=TRUE."))
    if (!is.ordered(b) && is.ordered(a)) return(paste(n, "es ordinal, pero entre estas categorías no hay orden: quita ordered=TRUE."))
    if (!identical(levels(a), levels(b))) {
      return(sprintf("Los niveles de %s son %s y deberían ser %s.", n, valor_txt(levels(a)), valor_txt(levels(b))))
    }
    return(paste(n, "no clasifica los datos que se piden."))
  }
  if (is.list(b)) {
    if (!is.list(a)) return(sprintf("%s es %s y debería ser una lista: usa list().", n, tipo_txt(a)))
    return(paste(n, "no contiene los valores que se piden."))
  }
  if (is.null(a)) return(paste(n, "está vacío (NULL)."))
  if (is.function(a)) return(paste(n, "es una función y debería ser un resultado: ¿te faltan los paréntesis?"))
  if (is.numeric(b) && is.character(a)) return(paste(n, "es texto y debería ser numérico. Los números van sin comillas."))
  if (is.character(b) && !is.character(a)) return(sprintf("%s es %s y debería ser texto.", n, tipo_txt(a)))
  if (is.logical(b) && !is.logical(a)) return(sprintf("%s es %s y debería ser TRUE o FALSE: guarda la comparación.", n, tipo_txt(a)))
  if (is.numeric(b) && is.logical(a) && !all(is.na(a))) return(paste(n, "contiene TRUE/FALSE y se piden los valores, no la comparación."))
  if (is.factor(a) || is.list(a)) return(sprintf("%s es %s y se esperaba algo %s.", n, tipo_txt(a), tipo_txt(b)))
  if (length(a) != length(b)) {
    return(sprintf("%s tiene %s y debería tener %d. Ahora contiene: %s.", n, cuantos(length(a)), length(b), valor_txt(a)))
  }
  if (length(b) == 1) return(sprintf("%s vale %s y debería valer %s.", n, valor_txt(a), valor_txt(b)))
  if (iguales(sort(as.vector(a)), sort(as.vector(b)))) return(paste(n, "tiene los valores correctos, pero en otro orden."))
  dif <- which(!mapply(function(x, y) iguales(x, y), as.vector(a), as.vector(b)))[1]
  if (is.na(dif)) return(paste(n, "tiene los valores correctos, pero con otros nombres."))
  sprintf("%s falla en la posición %d: tiene %s y debería tener %s.", n, dif,
          valor_txt(as.vector(a)[dif]), valor_txt(as.vector(b)[dif]))
}


# ---- Caja de arena: funciones que en la web se comportan de otra forma --------

caja <- new.env(parent = globalenv())

registra <- function(fun, args = list(), valor = NULL) {
  ESTADO$graficos[[length(ESTADO$graficos) + 1]] <- list(fun = fun, args = args, valor = valor)
}

# Gráficos: se dibujan igual que siempre, pero queda apuntado qué se ha pedido.
for (f in c("plot", "hist", "barplot", "boxplot", "pie", "lines", "points", "abline", "legend",
            "text", "polygon", "title", "par", "layout", "image", "contour", "persp", "axis",
            "grid", "segments", "arrows", "mtext", "matplot", "dotchart", "pairs")) local({
  nombre <- f
  real <- get(nombre, envir = asNamespace("graphics"))
  caja[[nombre]] <- function(...) {
    args <- list(...)
    r <- withVisible(real(...))
    registra(nombre, args, r$value)
    if (r$visible) r$value else invisible(r$value)
  }
})
caja$curve <- function(...) { registra("curve"); graphics::curve(...) }
caja$dotplot <- function(x, ...) {
  registra("dotplot", list(x = x, ...))
  graphics::dotchart(as.numeric(x), labels = names(x))
}
caja$scatterplot3d <- function(x, y = NULL, z = NULL, ...) {
  registra("scatterplot3d", list(x = x, y = y, z = z, ...))
  graphics::plot(x, y, xlab = "x", ylab = "y")
}

nada <- function(...) invisible(NULL)
for (f in c("View", "install.packages", "update.packages", "help", "?", "help.search", "example", "q", "quit",
            "setwd", "Sys.sleep", "dev.off", "dev.new", "graphics.off", "windows", "x11", "X11",
            "png", "jpeg", "pdf", "tiff", "bmp", "svg", "system", "shell", "savehistory", "save.image")) {
  caja[[f]] <- nada
}
caja$readline <- function(...) ""

# Paquetes que se dan por cargados porque aquí tienen sustituto.
FALSOS <- c("xlsx", "readxl", "openxlsx", "readr", "lattice", "scatterplot3d", "cluster")
caja$library <- function(package, ..., character.only = FALSE) {
  if (missing(package)) return(invisible())
  p <- if (character.only) package else as.character(substitute(package))
  if (p %in% FALSOS) return(invisible(p))
  base::library(p, character.only = TRUE)
}
caja$require <- function(package, ..., character.only = FALSE) {
  p <- if (character.only) package else as.character(substitute(package))
  if (p %in% FALSOS) return(invisible(TRUE))
  invisible(suppressWarnings(base::require(p, character.only = TRUE, quietly = TRUE)))
}
caja$`::` <- function(pkg, name) {
  p <- as.character(substitute(pkg)); n <- as.character(substitute(name))
  if (exists(n, envir = caja, inherits = FALSE)) return(get(n, envir = caja))
  getExportedValue(p, n)
}

# Lectura de datos: da igual la carpeta o la dirección, se busca por nombre de archivo.
ruta <- function(file) {
  if (!is.character(file) || length(file) != 1) return(file)
  b <- tolower(basename(gsub("\\\\", "/", sub("[?#].*$", "", file))))
  b <- gsub("\\s*\\([0-9]+\\)", "", b)     # "hoja_empresa (1).xlsx"
  hay <- list.files(file.path(ESTADO$raiz, ESTADO$carpeta))
  i <- match(b, tolower(hay))
  if (is.na(i)) file else file.path(ESTADO$raiz, ESTADO$carpeta, hay[i])
}
for (f in c("read.csv", "read.csv2", "read.table", "read.delim", "read.delim2")) local({
  real <- get(f, envir = asNamespace("utils"))
  caja[[f]] <- function(file, ..., check.names = TRUE) {
    if (missing(file)) return(real(..., check.names = check.names))
    r <- ruta(file)
    # El separador y los decimales de estos dos dependen de cómo se guardaran al pasar de Excel.
    if (is.character(r) && basename(r) %in% c("hoja_empresa.csv", "volcano-events.csv")) {
      return(utils::read.csv(r, check.names = check.names))
    }
    real(r, ..., check.names = check.names)
  }
})
caja$file.exists <- function(...) base::file.exists(vapply(c(...), ruta, ""))
caja$file.choose <- function(...) ESTADO$elegido
lee_excel <- function(file, puntos) {
  r <- ruta(sub("\\.xlsx?$", ".csv", file, ignore.case = TRUE))
  if (!base::file.exists(r)) stop(sprintf("cannot open file '%s': No such file or directory", file), call. = FALSE)
  utils::read.csv(r, check.names = puntos)
}
caja$read_excel <- caja$read_xlsx <- function(path, ...) lee_excel(path, FALSE)
caja$read_csv <- function(file, ...) lee_excel(file, FALSE)
caja$read.xlsx <- caja$read.xlsx2 <- function(file, ...) lee_excel(file, TRUE)


# ---- Datos -------------------------------------------------------------------

# Copia los archivos de datos y prepara una segunda versión con otros valores, que
# sirve para comprobar que el script funciona y no lleva los resultados escritos a mano.
prepara_datos <- function(origen, raiz = file.path(tempdir(), "eqe")) {
  ESTADO$raiz <- raiz
  for (v in c("normal", "variante")) dir.create(file.path(raiz, v), recursive = TRUE, showWarnings = FALSE)
  for (a in list.files(origen, pattern = "\\.(csv|txt)$")) {
    lineas <- readLines(file.path(origen, a), encoding = "UTF-8", warn = FALSE)
    cuerpo <- lineas[-1]
    writeLines(lineas, file.path(raiz, "normal", a), useBytes = TRUE)
    medio <- if (length(cuerpo) > 20) cuerpo[seq(1, length(cuerpo), 2)] else rev(cuerpo)[-1]
    writeLines(c(lineas[1], medio), file.path(raiz, "variante", a), useBytes = TRUE)
  }
  for (v in c("normal", "variante")) {
    lee <- function(a) utils::read.csv(file.path(raiz, v, a), check.names = FALSE)
    ESTADO$tablas[[v]] <- list(empresa = lee("hoja_empresa.csv"), volcanes = lee("volcano-events.csv"))
  }
  invisible(TRUE)
}

nuevo_entorno <- function(datos) {
  # Las tablas van en un entorno aparte para que rm(list=ls()) no se las lleve.
  cargadas <- new.env(parent = caja)
  t <- ESTADO$tablas[[ESTADO$carpeta]]
  if ("empresa" %in% datos) cargadas$hoja_empresa <- t$empresa
  if ("volcanes" %in% datos) cargadas$volcano.events <- cargadas$volcano_events <- t$volcanes
  new.env(parent = cargadas)
}


# ---- Ejecutar un script --------------------------------------------------------

analiza <- function(codigo) {
  tryCatch(parse(text = codigo, keep.source = TRUE), error = function(e) e)
}

# Nombre y valor de una asignación simple (x = 1, x <- 1, 1 -> x); si no lo es, NULL.
asignacion <- function(e) {
  if (!is.call(e) || !is.name(e[[1]])) return(NULL)
  f <- as.character(e[[1]])
  if (f %in% c("=", "<-", "<<-") && length(e) == 3 && (is.name(e[[2]]) || is.character(e[[2]]))) {
    return(list(nombre = as.character(e[[2]]), valor = e[[3]]))
  }
  NULL
}

ejecuta <- function(exprs, env, cambia = list(), limite = LIMITE) {
  ESTADO$graficos <- list()
  r <- list(error = NULL, avisos = list(), consola = character(), salida = character())
  fuentes <- attr(exprs, "srcref")
  antes <- ls(globalenv(), all.names = TRUE)
  adjuntos <- search()
  op <- options(width = 80)
  viejas <- options()
  nivel <- sink.number()
  t0 <- proc.time()[["elapsed"]]
  on.exit({
    setTimeLimit()
    while (sink.number() > nivel) sink()
    options(viejas); options(op)
    for (p in setdiff(search(), adjuntos)) try(detach(p, character.only = TRUE), silent = TRUE)
  })

  for (i in seq_along(exprs)) {
    linea <- if (is.null(fuentes)) NA_integer_ else as.integer(fuentes[[i]])[1]
    error <- NULL
    tf <- tempfile()
    con <- file(tf, "w", encoding = "UTF-8")
    sink(con)
    queda <- limite - (proc.time()[["elapsed"]] - t0)
    withCallingHandlers(
      tryCatch({
        setTimeLimit(elapsed = max(0.2, queda), transient = TRUE)
        v <- withVisible(eval(exprs[[i]], env))
        if (v$visible) print(v$value)
      }, error = function(e) error <<- e),
      warning = function(w) {
        r$avisos[[length(r$avisos) + 1]] <<- list(linea = linea, mensaje = conditionMessage(w))
        invokeRestart("muffleWarning")
      },
      message = function(m) { cat(conditionMessage(m)); invokeRestart("muffleMessage") }
    )
    setTimeLimit()
    while (sink.number() > nivel) sink()
    close(con)
    sale <- readLines(tf, n = MAX_LINEAS, warn = FALSE, encoding = "UTF-8")
    unlink(tf)

    r$salida <- c(r$salida, sale)
    if (!is.null(fuentes) && length(r$consola) < MAX_LINEAS) {
      eco <- as.character(fuentes[[i]])
      r$consola <- c(r$consola, paste0(c("> ", rep("+ ", length(eco) - 1)), eco), sale)
    }
    if (!is.null(error)) {
      mensaje <- conditionMessage(error)
      r$error <- list(tipo = if (grepl("time limit", mensaje)) "tiempo" else "ejecucion",
                      mensaje = mensaje, linea = linea)
      r$consola <- c(r$consola, paste("Error:", mensaje))
      break
    }
    # En la comprobación con otros datos, se cambia el valor nada más asignarlo.
    a <- asignacion(exprs[[i]])
    if (!is.null(a) && a$nombre %in% names(cambia)) {
      assign(a$nombre, cambia[[a$nombre]], envir = env)
      cambia[[a$nombre]] <- NULL
    }
  }

  # Lo creado con <<- acaba en el entorno global: se devuelve a su sitio.
  for (n in setdiff(ls(globalenv(), all.names = TRUE), antes)) {
    if (n != ".Random.seed") {
      assign(n, get(n, envir = globalenv()), envir = env)
      rm(list = n, envir = globalenv())
    }
  }
  if (length(r$consola) > MAX_LINEAS) r$consola <- c(r$consola[seq_len(MAX_LINEAS)], "… (salida recortada)")
  r$graficos <- ESTADO$graficos
  r
}

sin_dibujar <- function(expr) {
  antes <- grDevices::dev.cur()
  grDevices::pdf(NULL)
  nuevo <- grDevices::dev.cur()
  on.exit({
    grDevices::dev.off(nuevo)
    if (antes > 1) grDevices::dev.set(antes)   # vuelve a donde dibuja el alumno
  })
  force(expr)
}


# ---- Comprobaciones --------------------------------------------------------------
# Son las órdenes que se escriben en el apartado [comprueba] de cada ejercicio.

ctx <- NULL   # u, s: entornos; ru, rs: ejecuciones; eu, es: código analizado

bien <- function(texto) list(ok = TRUE, texto = texto)
mal <- function(texto) list(ok = FALSE, texto = texto)
# Algo que no está. Si el script se ha parado antes, no es un fallo aparte: la web no lo enseña.
ausente <- function(texto) c(mal(texto), list(cortada = !is.null(ctx$ru$error)))

es_literal <- function(e) {
  if (is.numeric(e) || is.character(e) || is.logical(e)) return(TRUE)
  if (!is.call(e) || !is.name(e[[1]])) return(FALSE)
  f <- as.character(e[[1]])
  if (f %in% c("-", "+", "(") && length(e) == 2) return(es_literal(e[[2]]))
  f == "c" && all(vapply(as.list(e)[-1], es_literal, NA))
}
ultimo_valor <- function(exprs, nombre) {
  v <- NULL
  for (e in as.list(exprs)) { a <- asignacion(e); if (!is.null(a) && a$nombre == nombre) v <- a }
  v
}
a_mano <- function(nombre) {
  # Escrito tal cual y sin que después lo haya ido cambiando un bucle.
  fijo <- function(exprs, env) {
    a <- ultimo_valor(exprs, nombre)
    !is.null(a) && es_literal(a$valor) && iguales(eval(a$valor, baseenv()), get(nombre, envir = env))
  }
  fijo(ctx$eu, ctx$u) && !fijo(ctx$es, ctx$s)
}

falta <- function(nombre) {
  parecido <- ls(ctx$u)[tolower(ls(ctx$u)) == tolower(nombre)]
  if (length(parecido)) {
    return(mal(sprintf("Tienes `%s`, pero se pide `%s`: R distingue mayúsculas y minúsculas.", parecido[1], nombre)))
  }
  ausente(sprintf("No encuentro `%s`. Tiene que llamarse exactamente así.", nombre))
}

# La variable vale lo mismo que en la solución.
valor <- function(nombre, texto = NULL) {
  if (!exists(nombre, envir = ctx$u, inherits = FALSE)) return(falta(nombre))
  a <- get(nombre, envir = ctx$u); b <- get(nombre, envir = ctx$s)
  if (!iguales(a, b)) return(mal(explica(nombre, a, b)))
  if (a_mano(nombre)) return(mal(sprintf("`%s` tiene el valor correcto, pero escrito a mano. Haz que lo calcule R.", nombre)))
  if (!is.null(texto)) return(bien(texto))
  corto <- length(b) == 1 && !is.list(b) && !is.function(b)
  bien(if (corto) sprintf("`%s` vale %s", nombre, valor_txt(b)) else sprintf("`%s` está bien", nombre))
}

# El script usa todas estas funciones u operadores.
usa <- function(..., texto = NULL) {
  pide <- c(...)
  faltan <- setdiff(pide, all.names(ctx$eu))
  if (length(faltan)) return(ausente(sprintf("Se pide usar `%s` y no aparece en tu script.", faltan[1])))
  bien(if (is.null(texto)) paste("Usas", paste0("`", pide, "`", collapse = ", ")) else texto)
}
usa_alguna <- function(..., texto = NULL) {
  pide <- c(...)
  if (!any(pide %in% all.names(ctx$eu))) {
    return(ausente(paste("Se pide usar", paste0("`", pide, "`", collapse = " o "), "y no aparece en tu script.")))
  }
  bien(if (is.null(texto)) paste("Usas", paste0("`", intersect(pide, all.names(ctx$eu)), "`", collapse = ", ")) else texto)
}
no_usa <- function(..., motivo = "en este ejercicio hay que hacerlo sin ella") {
  sobra <- intersect(c(...), all.names(ctx$eu))
  if (length(sobra)) return(mal(sprintf("Has usado `%s`: %s.", sobra[1], motivo)))
  bien(paste("No usas", paste0("`", c(...), "`", collapse = ", ")))
}

# Condición libre sobre las variables del alumno.
cumple <- function(condicion, texto, fallo) {
  e <- substitute(condicion)
  for (n in intersect(all.vars(e), ls(ctx$s))) {
    if (!exists(n, envir = ctx$u, inherits = FALSE) && !exists(n, envir = parent.env(ctx$u), inherits = FALSE)) return(falta(n))
  }
  v <- tryCatch(isTRUE(as.vector(eval(e, list(igual = iguales), ctx$u))), error = function(e) FALSE)
  if (v) bien(texto) else mal(fallo)
}

# La función del alumno devuelve lo mismo que la de la solución con cada juego de datos.
llamada_txt <- function(nombre, args) {
  t <- vapply(args, function(a) if (is.data.frame(a)) "tabla" else paste(deparse(a), collapse = ""), "")
  n <- names(args)
  if (!is.null(n)) t <- ifelse(nzchar(n), paste0(n, "=", t), t)
  sprintf("%s(%s)", nombre, paste(t, collapse = ", "))
}
llama <- function(f, args) {
  r <- list(error = NULL, visible = FALSE, valor = NULL)
  tf <- tempfile(); con <- file(tf, "w", encoding = "UTF-8"); nivel <- sink.number(); sink(con)
  tryCatch({
    setTimeLimit(elapsed = 2, transient = TRUE)
    v <- suppressMessages(suppressWarnings(withVisible(do.call(f, args))))
    r$visible <- v$visible; r["valor"] <- list(v$value)
  }, error = function(e) r$error <<- conditionMessage(e))
  setTimeLimit()
  while (sink.number() > nivel) sink()
  close(con)
  r$salida <- readLines(tf, n = MAX_LINEAS, warn = FALSE, encoding = "UTF-8")
  unlink(tf)
  r
}
funcion <- function(nombre, ...) {
  if (!exists(nombre, envir = ctx$u, inherits = FALSE)) return(falta(nombre))
  f <- get(nombre, envir = ctx$u); g <- get(nombre, envir = ctx$s)
  if (!is.function(f)) return(mal(sprintf("`%s` existe, pero no es una función. Se define con %s = function(...) { ... }", nombre, nombre)))
  for (args in list(...)) {
    q <- llamada_txt(nombre, args)
    a <- llama(f, args); b <- llama(g, args)
    if (!is.null(a$error)) {
      if (grepl("time limit", a$error)) return(mal(sprintf("`%s` no termina nunca: revisa la condición del bucle.", q)))
      return(mal(sprintf("`%s` da error: %s", q, a$error)))
    }
    pb <- tokens(b$salida)
    if (length(pb) && !contiene(tokens(a$salida), pb)) {
      hay <- if (length(a$salida)) paste0("«", paste(utils::head(trimws(a$salida), 4), collapse = " / "), "»") else "nada"
      return(mal(sprintf("`%s` debería mostrar «%s» y muestra %s.", q, paste(utils::head(trimws(b$salida), 4), collapse = " / "), hay)))
    }
    if (!length(pb) && !iguales(a$valor, b$valor)) {
      if (length(a$salida) && contiene(tokens(a$salida), tokens(utils::capture.output(print(b$valor))))) {
        return(mal(sprintf("`%s` muestra el resultado con print(), pero no lo devuelve: usa return().", q)))
      }
      return(mal(explica(q, a$valor, b$valor)))
    }
    if (!length(pb) && b$visible && !a$visible && !length(a$salida)) {
      return(mal(sprintf("`%s` calcula bien, pero al llamarla no se ve nada: acaba en una asignación. Añade return().", q)))
    }
  }
  bien(sprintf("`%s()` funciona con %d pruebas distintas", nombre, length(list(...))))
}

# Lo que se ve en la consola incluye lo que muestra la solución.
tokens <- function(lineas) {
  t <- gsub("^\\s*\\[[0-9]+\\]", " ", lineas)
  t <- unlist(strsplit(gsub("[\"']", "", t), "[[:space:]]+"))
  t <- t[nzchar(t)]
  n <- suppressWarnings(as.numeric(t))
  t[!is.na(n)] <- num_txt(signif(n[!is.na(n)], 5))
  as.character(t)
}
contiene <- function(grande, chico) {
  k <- length(chico); n <- length(grande)
  if (k == 0) return(TRUE)
  if (k > n) return(FALSE)
  for (i in which(grande[seq_len(n - k + 1)] == chico[1])) if (all(grande[i:(i + k - 1)] == chico)) return(TRUE)
  FALSE
}
imprime <- function(texto = "La consola muestra lo que se pide") {
  a <- tokens(ctx$ru$salida); b <- tokens(ctx$rs$salida)
  if (contiene(a, b)) return(bien(texto))
  if (!length(a)) return(ausente("No se muestra nada en la consola. Dentro de un bucle o una función hace falta print()."))
  ausente(sprintf("En la consola debería verse «%s» y se ve «%s».",
              paste(utils::head(b, 12), collapse = " "), paste(utils::head(a, 12), collapse = " ")))
}

# Hay un gráfico de ese tipo con los datos que se piden.
POSICION <- list(plot = c("x", "y", "type"), lines = c("x", "y", "type"), points = c("x", "y", "type"),
                 hist = c("x", "breaks"), barplot = "height", pie = c("x", "labels"),
                 abline = c("a", "b", "h", "v"), par = character())
arg <- function(g, nombre, pos = match(nombre, POSICION[[g$fun]])) {
  a <- g$args; n <- names(a)
  if (is.null(n)) n <- rep("", length(a))
  if (nombre %in% n) return(a[[which(n == nombre)[1]]])
  libres <- which(n == "")
  if (!is.na(pos) && length(libres) >= pos) a[[libres[pos]]] else NULL
}
xy <- function(g) tryCatch({
  p <- grDevices::xy.coords(arg(g, "x", 1), arg(g, "y", 2))
  list(as.numeric(p$x), as.numeric(p$y))
}, error = function(e) NULL)
mismos_datos <- function(tipo, a, b) {
  suelto <- function(x) if (is.numeric(x) || is.table(x)) sort(as.numeric(x)) else NULL
  if (tipo %in% c("plot", "lines", "points")) {
    p <- xy(a); q <- xy(b)
    return(!is.null(p) && !is.null(q) && iguales(p[[1]], q[[1]]) && iguales(p[[2]], q[[2]]))
  }
  if (tipo == "boxplot") {
    ordena <- function(s) s[, do.call(order, as.data.frame(t(s))), drop = FALSE]
    s <- a$valor$stats; t <- b$valor$stats
    return(is.matrix(s) && identical(dim(s), dim(t)) && iguales(as.vector(ordena(s)), as.vector(ordena(t))))
  }
  nombre <- if (tipo == "barplot") "height" else "x"
  x <- suelto(arg(a, nombre, 1)); y <- suelto(arg(b, nombre, 1))
  !is.null(x) && iguales(x, y)
}
rotulo <- function(g, cual, siguientes) {
  lleno <- function(x) !is.null(x) && !isFALSE(x) && any(nzchar(trimws(as.character(x))))
  if (lleno(arg(g, cual))) return(TRUE)
  any(vapply(siguientes, function(k) k$fun == "title" && lleno(arg(k, cual, if (cual == "main") 1 else NA)), NA))
}
grafico <- function(tipo, n = 1, datos = TRUE, titulo = FALSE, ejes = FALSE, igual = NULL, pon = NULL, texto = NULL) {
  de <- function(l) which(vapply(l, function(g) g$fun == tipo, NA))
  iu <- de(ctx$ru$graficos); is <- de(ctx$rs$graficos)
  if (!length(iu)) {
    return(ausente(sprintf("No encuentro ningún `%s()` en tu script.", tipo)))
  }
  ref <- ctx$rs$graficos[[is[n]]]
  otros <- if (length(is) > 1 && is.character(arg(ref, "main"))) {
    sprintf("Ningún `%s()` dibuja lo que se pide para «%s».", tipo, arg(ref, "main"))
  } else sprintf("El `%s()` no dibuja los datos que se piden.", tipo)
  fallo <- NULL
  for (i in iu) {
    g <- ctx$ru$graficos[[i]]
    sig <- ctx$ru$graficos[-seq_len(i)]
    corte <- which(vapply(sig, function(k) k$fun %in% c("plot", "hist", "barplot", "boxplot", "pie"), NA))
    if (length(corte)) sig <- sig[seq_len(corte[1] - 1)]
    f <- NULL
    if (datos && !mismos_datos(tipo, g, ref)) f <- otros
    for (k in igual) if (is.null(f) && !iguales(arg(g, k), arg(ref, k))) {
      f <- if (is.null(arg(g, k))) sprintf("Al `%s()` le falta el argumento `%s`.", tipo, k)
           else sprintf("En `%s()`, `%s` vale %s y debería valer %s.", tipo, k, valor_txt(arg(g, k)), valor_txt(arg(ref, k)))
    }
    for (k in pon) if (is.null(f) && is.null(arg(g, k))) f <- sprintf("Al `%s()` le falta el argumento `%s`.", tipo, k)
    if (is.null(f) && titulo && !rotulo(g, "main", sig)) f <- sprintf("Al `%s()` le falta el título: usa `main`.", tipo)
    if (is.null(f) && ejes && !(rotulo(g, "xlab", sig) && rotulo(g, "ylab", sig))) {
      f <- sprintf("Al `%s()` le faltan los nombres de los ejes: usa `xlab` e `ylab`.", tipo)
    }
    if (is.null(f)) return(bien(if (is.null(texto)) sprintf("El `%s()` está bien", tipo) else texto))
    if (is.null(fallo) || f != otros) fallo <- f
  }
  mal(fallo)
}
recta <- function(h) {
  for (g in ctx$ru$graficos) if (g$fun == "abline") {
    if (iguales(arg(g, "h"), h) || (iguales(arg(g, "a"), h) && iguales(arg(g, "b"), 0))) {
      return(bien(sprintf("La recta horizontal está en %s", num_txt(h))))
    }
  }
  ausente(sprintf("Falta la recta horizontal en %s: usa `abline(h=%s)` después del `plot()`.", num_txt(h), num_txt(h)))
}
leyenda <- function(cuantas) {
  for (g in ctx$ru$graficos) if (g$fun == "legend") {
    textos <- Filter(function(a) (is.character(a) || is.expression(a)) && length(a) >= cuantas, g$args)
    if (length(textos)) return(bien("Hay leyenda con los nombres de las curvas"))
    return(mal(sprintf("A la leyenda le faltan los nombres: `legend=c(...)` con %d textos.", cuantas)))
  }
  ausente("Falta la leyenda: usa `legend()` después de dibujar las curvas.")
}
paneles <- function(filas, columnas) {
  son <- paste(filas, if (filas == 1) "fila y" else "filas y", columnas, if (columnas == 1) "columna" else "columnas")
  for (g in ctx$ru$graficos) if (g$fun == "layout" && iguales(dim(g$args[[1]]), c(filas, columnas))) {
    return(bien(paste("La ventana tiene", son)))
  }
  otra <- NULL
  for (g in ctx$ru$graficos) if (g$fun == "par") {
    m <- arg(g, "mfrow"); if (is.null(m)) m <- arg(g, "mfcol")
    if (iguales(m, c(filas, columnas))) return(bien(paste("La ventana tiene", son)))
    if (is.numeric(m)) otra <- m
  }
  if (!is.null(otra)) {
    return(mal(sprintf("Con `par()` has puesto `c(%s)` y se piden %s: `c(%d, %d)`.", toString(otra), son, filas, columnas)))
  }
  ausente(sprintf("Falta dividir la ventana con `par(mfrow=c(%d, %d))`.", filas, columnas))
}

pasa_pruebas <- function(comprueba) {
  lapply(as.list(comprueba), function(e) {
    tryCatch(eval(e, environment(pasa_pruebas)),
             error = function(err) mal(paste("No he podido comprobar esto:", conditionMessage(err))))
  })
}


# ---- Corregir ---------------------------------------------------------------------

limpia <- function(x) sub("^\ufeff", "", gsub("\r\n?", "\n", x))
sin_comentarios <- function(x) {
  l <- trimws(strsplit(limpia(x), "\n")[[1]])
  l[nzchar(l) & !startsWith(l, "#")]
}

corrige <- function(codigo, plantilla, solucion, comprueba, variantes = character(), datos = character()) {
  codigo <- limpia(codigo)
  if (!length(sin_comentarios(codigo))) return(list(estado = "vacio", superado = FALSE))
  if (identical(sin_comentarios(codigo), sin_comentarios(plantilla))) return(list(estado = "sin_tocar", superado = FALSE))
  eu <- analiza(codigo)
  if (inherits(eu, "error")) {
    m <- conditionMessage(eu)
    l <- as.integer(sub("<text>:", "", regmatches(m, regexpr("<text>:[0-9]+", m))))
    if (!length(l)) l <- NA_integer_
    return(list(estado = "sintaxis", superado = FALSE, error = list(tipo = "sintaxis", mensaje = m, linea = l)))
  }

  es <- analiza(solucion)
  pruebas <- analiza(comprueba)
  set.seed(NULL)
  ESTADO$elegido <- c(empresa = "hoja_empresa.csv", volcanes = "volcano-events.csv", archivos = "piedras.txt")[c(datos, "archivos")[1]]
  if (grepl("plant-data", solucion)) ESTADO$elegido <- "plant-data.txt"

  ESTADO$carpeta <- "normal"
  s <- nuevo_entorno(datos); rs <- sin_dibujar(ejecuta(es, s))
  if (!is.null(rs$error)) stop("La solución de referencia falla: ", rs$error$mensaje)
  u <- nuevo_entorno(datos); ru <- ejecuta(eu, u)
  ctx <<- list(u = u, s = s, ru = ru, rs = rs, eu = eu, es = es)
  res <- pasa_pruebas(pruebas)
  todo <- is.null(ru$error) && all(vapply(res, function(p) p$ok, NA))

  # Segunda vuelta con otros datos, solo si con los normales está todo bien.
  otras <- lapply(variantes, function(v) {
    e <- new.env(parent = globalenv()); eval(parse(text = v), e); mget(ls(e), envir = e)
  })
  if (length(datos) && !length(otras)) otras <- list(list())
  if (todo && length(otras)) {
    ESTADO$carpeta <- "variante"
    for (cambia in otras) {
      s2 <- nuevo_entorno(datos); r2 <- sin_dibujar(ejecuta(es, s2, cambia))
      u2 <- nuevo_entorno(datos); k2 <- sin_dibujar(ejecuta(eu, u2, cambia))
      ctx <<- list(u = u2, s = s2, ru = k2, rs = r2, eu = eu, es = es)
      p2 <- pasa_pruebas(pruebas)
      if (!is.null(k2$error) || !all(vapply(p2, function(p) p$ok, NA))) {
        que <- if (length(cambia)) paste0("`", names(cambia), "`", collapse = " y ") else "los datos"
        res <- c(res, list(mal(sprintf(
          "Con estos datos sale bien, pero al cambiar %s deja de funcionar. Seguramente hay algún resultado escrito a mano.", que))))
        todo <- FALSE
        break
      }
    }
    ESTADO$carpeta <- "normal"
    if (todo) res <- c(res, list(bien("Funciona también con otros datos")))
  }
  ctx <<- NULL
  list(estado = if (todo) "superado" else if (!is.null(ru$error)) "error" else "a_medias",
       superado = todo, error = ru$error, avisos = ru$avisos, pruebas = res, consola = ru$consola)
}


# ---- Salida en JSON para la web ------------------------------------------------------

a_json <- function(x) {
  if (is.null(x)) return("null")
  if (is.list(x)) {
    v <- vapply(x, a_json, "")
    if (is.null(names(x))) return(paste0("[", paste(v, collapse = ","), "]"))
    return(paste0("{", paste0(vapply(names(x), a_json, ""), ":", v, collapse = ","), "}"))
  }
  if (length(x) != 1) return(paste0("[", paste(vapply(as.list(x), a_json, ""), collapse = ","), "]"))
  if (is.na(x)) return("null")
  if (is.logical(x)) return(if (x) "true" else "false")
  if (is.numeric(x)) return(format(x, digits = 15))
  t <- enc2utf8(as.character(x))
  t <- gsub("\\", "\\\\", t, fixed = TRUE)
  t <- gsub('"', '\\"', t, fixed = TRUE)
  t <- gsub("\n", "\\n", t, fixed = TRUE)
  t <- gsub("\r", "\\r", t, fixed = TRUE)
  t <- gsub("\t", "\\t", t, fixed = TRUE)
  t <- gsub("[[:cntrl:]]", "", t)
  paste0('"', t, '"')
}
corrige_json <- function(...) {
  r <- corrige(...)
  if (!is.null(r$consola)) r$consola <- as.list(r$consola)
  if (!is.null(r$pruebas)) r$pruebas <- unname(r$pruebas)
  a_json(r)
}
