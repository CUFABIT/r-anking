# Lo lanza prueba.mjs, una vez por tramo. Para cada ejercicio comprueba que:
#  - la plantilla sin tocar no pasa y la solución sí
#  - no pasa un script con los resultados escritos a mano
#  - no pasa la solución si se le quita cualquiera de sus pasos
#  - los casos de casos.txt dan lo que se espera
local({
  Sys.setenv(LANGUAGE = "en")
  args <- commandArgs(TRUE)
  EQE <- new.env(parent = globalenv())
  eval(parse(text = readLines(file.path(args[1], "r", "corrector.R"), encoding = "UTF-8"), encoding = "UTF-8"), EQE)
  EQE$prepara_datos(file.path(args[1], "datos"))
  grDevices::pdf(NULL)

  lee <- function(id, f) readLines(file.path(args[2], id, f), encoding = "UTF-8", warn = FALSE)
  une <- function(x) paste(x, collapse = "\n")
  ids <- readLines(file.path(args[2], paste0("ids", args[3], ".txt")))
  fallos <- 0; vistos <- 0
  dime <- function(...) { fallos <<- fallos + 1; cat("  MAL ", id, ": ", ..., "\n", sep = "") }

  # Pasos que se pueden quitar sin que importe: cargar datos que ya están y llamadas de ejemplo.
  SOBRAN <- "^(hoja_empresa|volcano.events) = read|^[a-z_]+\\(|^(k|cuadrados)$"
  # Datos que el propio enunciado da escritos.
  EXENTOS <- "4-1 rocas"

  for (id in ids) {
    pla <- une(lee(id, "plantilla.R")); sol <- une(lee(id, "solucion.R")); com <- une(lee(id, "comprueba.R"))
    var <- Filter(nzchar, lee(id, "variantes.txt")); dat <- Filter(nzchar, lee(id, "datos.txt"))
    corrige <- function(x) EQE$corrige(x, pla, sol, com, var, dat)

    r <- corrige(pla)
    if (r$estado != "sin_tocar") dime("la plantilla da estado ", r$estado)
    r <- tryCatch(corrige(sol), error = function(e) list(superado = FALSE, estado = conditionMessage(e)))
    if (!r$superado) {
      dime("la solución no pasa: ", r$estado, " ", r$error$mensaje)
      for (p in r$pruebas) if (!p$ok) cat("       - ", p$texto, "\n", sep = "")
      next
    }
    if (length(r$avisos)) dime("la solución da avisos: ", r$avisos[[1]]$mensaje)

    exprs <- parse(text = sol, keep.source = FALSE)
    env <- EQE$nuevo_entorno(dat)
    EQE$ejecuta(exprs, env)
    codigo <- function(l) une(vapply(as.list(l), function(e) une(deparse(e)), ""))

    for (k in seq_along(exprs)) {
      a <- EQE$asignacion(exprs[[k]])
      if (!is.null(a) && grepl(sprintf('"%s"', a$nombre), com, fixed = TRUE) && !EQE$es_literal(a$valor)) {
        v <- get(a$nombre, envir = env)
        if (!is.function(v) && une(deparse(v)) != une(deparse(a$valor)) && paste(id, a$nombre) != EXENTOS) {
          q <- exprs; q[[k]] <- call("=", as.name(a$nombre), v)
          if (corrige(codigo(q))$superado) dime("pasa con `", a$nombre, "` escrito a mano")
        }
      }
      if (length(exprs) > 1 && !grepl(SOBRAN, deparse(exprs[[k]])[1]) && corrige(codigo(exprs[-k]))$superado) {
        dime("pasa sin: ", substr(deparse(exprs[[k]])[1], 1, 60))
      }
    }

    for (f in list.files(file.path(args[2], id), pattern = "^caso[0-9]+\\.R$")) {
      vistos <- vistos + 1
      q <- lee(id, sub("R$", "txt", f)); r <- corrige(une(lee(id, f)))
      textos <- c(r$error$mensaje, vapply(Filter(function(p) !p$ok, r$pruebas), function(p) p$texto, ""))
      if (q[1] == "vale" && !r$superado) dime(f, " debería valer: ", r$estado, " ", une(textos))
      if (q[1] == "falla" && r$superado) dime(f, " debería fallar")
      if (q[1] == "falla" && nzchar(q[2]) && !any(grepl(q[2], c(r$estado, textos), fixed = TRUE))) {
        dime(f, " no dice «", q[2], "» sino: ", r$estado, " ", une(textos))
      }
    }
  }
  cat(sprintf("tramo %s: %d ejercicios, %d casos, %d fallos\n", args[3], length(ids), vistos, fallos))
  quit(status = as.integer(fallos > 0))
})
