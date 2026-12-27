// Explica en castellano lo que R dice en inglés.

const FUNCIONES = ('c sum prod mean median max min length seq rep sqrt abs log exp sin cos tan round sort rev order which '
  + 'which.max which.min cumsum sd var quantile summary weighted.mean factor levels table tapply grep paste print cat '
  + 'data.frame read.csv read.table read_excel read.xlsx nrow ncol names head tail str View plot lines points abline legend '
  + 'par hist barplot pie boxplot list matrix return is.na is.ordered unique sample rnorm runif rbinom set.seed class library '
  + 'attach subset cbind rbind outer image contour ifelse as.numeric as.character').split(' ');

const cod = (t) => (t.includes('`') ? `\`\` ${t} \`\`` : `\`${t}\``);

function distancia(a, b) {
  let fila = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] !== b[j - 1]));
    }
    fila = nueva;
  }
  return fila[b.length];
}
function parecido(nombre, lista) {
  const n = nombre.toLowerCase();
  const cerca = lista.filter((x) => x !== nombre)
    .map((x) => [distancia(n, x.toLowerCase()), x])
    .filter(([d]) => d <= (nombre.length > 4 ? 2 : 1))
    .sort((a, b) => a[0] - b[0]);
  return cerca[0]?.[1] ?? null;
}
const sinTextos = (codigo) => codigo.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|#[^\n]*/g, '');
const creadas = (codigo) => [...new Set([...sinTextos(codigo).matchAll(/([A-Za-z.][\w.]*)\s*(?:=(?!=)|<-)/g)].map((m) => m[1]))];

// Paréntesis, corchetes, llaves y comillas que se abren y no se cierran.
export function sinCerrar(codigo) {
  const pila = [];
  const pareja = { ')': '(', ']': '[', '}': '{' };
  let n = 1;
  for (let i = 0; i < codigo.length; i++) {
    const c = codigo[i];
    if (c === '\n') n++;
    else if (c === '#') { while (i + 1 < codigo.length && codigo[i + 1] !== '\n') i++; }
    else if (c === '"' || c === "'") {
      const desde = n;
      let j = i + 1;
      while (j < codigo.length && codigo[j] !== c) { if (codigo[j] === '\\') j++; else if (codigo[j] === '\n') n++; j++; }
      if (j >= codigo.length) return { signo: c, linea: desde };
      i = j;
    } else if ('([{'.includes(c)) pila.push({ signo: c, linea: n });
    else if (pareja[c] && pila.at(-1)?.signo === pareja[c]) pila.pop();
  }
  return pila.at(-1) ?? null;
}

const abierto = (x) => {
  const a = sinCerrar(x.codigo);
  if (!a) return '';
  const que = { '(': 'el paréntesis', '[': 'el corchete', '{': 'la llave' }[a.signo] ?? 'las comillas';
  return ` Mira ${que} \`${a.signo}\` que abres en la línea ${a.linea} y no cierras.`;
};
const RARAS = [
  [/[“”«»]/, 'Las comillas tienen que ser rectas (`"`), no de las curvas que pone Word o el móvil. Bórralas y escríbelas en R.'],
  [/[‘’´]/, "Hay un apóstrofo o una comilla curva. Usa la recta: `'` o `\"`."],
  [/[\u00a0\u2007\u202f\u200b]/, 'Hay un espacio raro, de los que se cuelan al copiar de un PDF o una web. Borra los espacios de esa línea y escríbelos otra vez.'],
  [/[–—−]/, 'Ese guion no es el signo menos: suele venir de copiar de un PDF. Bórralo y escribe `-`.'],
  [/…/, 'Los tres puntos `…` son un solo carácter raro. Bórralo.'],
];

// [mensaje de R, explicación] y, si sale en la chuleta: mensaje en español, ejemplo y, si hace
// falta, otra explicación para cuando pasa en tu ordenador.
const REGLAS = [
  [/'\.\.\.' used in an incorrect context/, () => 'Queda un hueco sin rellenar: cambia los `...` por tu respuesta.'],
  [/^object '(.+)' not found/, (m, x) => {
    const otro = parecido(m[1], [...creadas(x.codigo), 'hoja_empresa', 'volcano.events']);
    return `No existe \`${m[1]}\`. O está escrito de otra forma, o no lo has creado antes de usarlo.${otro ? ` ¿Querías decir \`${otro}\`?` : ' Si es un texto, va entre comillas.'}`;
  }, "objeto 'x' no encontrado", "Error: object 'x' not found"],
  [/^could not find function "(.+)"/, (m, x) => {
    if (creadas(x.codigo).includes(m[1])) return `\`${m[1]}\` es una variable, no una función. Para multiplicar pon el \`*\`; para elegir un elemento, corchetes.`;
    if (/<-$/.test(m[1])) return 'A la izquierda del `=` solo puede ir un nombre de variable.';
    const otra = parecido(m[1], [...FUNCIONES, ...creadas(x.codigo)]);
    return `No existe ninguna función \`${m[1]}\`. Revisa cómo se escribe${otra ? `: ¿querías decir \`${otra}\`?` : ', mayúsculas incluidas.'}`;
  }, 'no se pudo encontrar la función "x"', 'Error: could not find function "Mean"'],
  [/unexpected 'else'/, () => 'El `else` va en la misma línea que la llave que cierra el `if`: `} else {`.', null, "Error: unexpected 'else' in \"else\""],
  [/unexpected end of input/, (m, x) => `El código se acaba antes de tiempo: falta cerrar algo.${abierto(x)}`, null, 'Error: unexpected end of input'],
  [/unexpected INCOMPLETE_STRING/, (m, x) => `Hay unas comillas que se abren y no se cierran.${abierto(x)}`],
  [/unexpected (?:symbol|numeric constant|string constant|SPECIAL|'function'|'if'|'for'|'while')/, (m, x) => {
    const a = sinCerrar(x.antes);
    if (a && a.linea < x.linea) return `Falta cerrar algo antes de esta línea.${abierto({ codigo: x.antes })}`;
    if (/unexpected string/.test(m[0])) return 'Aparece un texto donde no toca. Falta una coma o un signo delante, o hay unas comillas de más.';
    if (/numeric/.test(m[0])) return 'Aparece un número donde no toca. Suele faltar una coma o un signo como `*` o `+` justo antes.';
    return 'Hay dos cosas seguidas sin nada en medio. Suele faltar una coma, un signo como `*` o el salto de línea. Un nombre de variable tampoco puede llevar espacios.';
  }, null, 'Error: unexpected symbol in "a b"'],
  [/unexpected '([)\]}])'/, (m) => `Sobra ese \`${m[1]}\`, o falta algo justo antes: el que lo abre, o un valor después de una coma o de un signo.`, null, "Error: unexpected ')' in \"(2+3))\""],
  [/unexpected (?:'='|assignment|EQ_ASSIGN)/, () => 'A la izquierda del `=` tiene que haber un solo nombre de variable: letras, números, puntos y guiones bajos, sin empezar por un número.', null, "Error: unexpected '=' in \"b? =\""],
  [/unexpected input|unexpected invalid/, (m, x) => RARAS.find(([r]) => r.test(x.texto))?.[1] ?? 'En esa línea hay un carácter que R no entiende.'],
  [/unexpected ','/, () => 'Sobra una coma, o falta el paréntesis de la función: `c(1, 2)`, no `1, 2`.'],
  [/unexpected '(.+?)'/, (m) => `El signo \`${m[1]}\` no puede ir ahí: falta un valor antes, o hay dos signos seguidos.`],
  [/without hex digits|unrecognized escape/, () => 'En R la barra `\\` es especial. En las rutas de Windows cambia cada `\\` por `/`: `"C:/Users/ana/datos.csv"`.', null, "Error: '\\U' used without hex digits in character string"],
  [/invalid \(do_set\) left-hand side|invalid assignment|left-hand side to assignment/, () => 'La asignación está al revés: el nombre va a la izquierda del `=` y el valor a la derecha.', 'lado izquierdo de la asignación inválida (do_set)', 'Error: invalid (do_set) left-hand side to assignment'],
  [/target of assignment expands/, () => 'A la izquierda del `=` solo puede ir un nombre de variable, no una cuenta.'],
  [/attempt to apply non-function/, () => 'Falta un `*`: en R `2(x)` no multiplica. Los paréntesis pegados a algo quieren decir «ejecuta esta función».', 'tentativa de aplicar una no-función', 'Error: attempt to apply non-function'],
  [/non-numeric argument to (?:binary|unary) operator|invalid argument to unary/, () => 'Estás haciendo cuentas con un texto. Mira si hay un número entre comillas o si has usado la variable que no era.', 'argumento no-numérico para operador binario', 'Error in "3" + 2 : non-numeric argument to binary operator'],
  [/[Nn]on-numeric (?:argument|variable)/, () => 'Esa función necesita números y le has dado un texto. Mira si hay algún número entre comillas.', 'Argumento no numérico para una función matemática', 'Error in sqrt("4") : non-numeric argument to mathematical function'],
  [/invalid 'type' \(character\)/, () => 'Estás sumando textos. Los números van sin comillas.'],
  [/argument "(.+)" is missing/, (m) => `A la función le falta el argumento \`${m[1]}\`.`, 'el argumento "y" está ausente, sin valor por omisión', 'Error: argument "y" is missing, with no default'],
  [/^unused argument/, () => 'Le das a la función un argumento que no tiene. Revisa cómo se llama y cuántos admite. Si querías pasar varios valores, júntalos con `c()`.', 'el argumento no fue usado (3)', 'Error: unused argument (3)'],
  [/differing number of rows/, () => 'Todas las columnas de una tabla tienen que tener la misma cantidad de datos. Cuenta los de cada una.', 'los argumentos implican un número diferente de filas: 4, 3', 'Error: arguments imply differing number of rows: 4, 3'],
  [/undefined columns selected/, () => 'Esa columna no existe en la tabla. Mira los nombres con `names(tabla)`: cuentan los espacios y las mayúsculas.', 'columnas no definidas seleccionadas', 'Error: undefined columns selected'],
  [/cannot open (?:the connection|file|URL)|cannot open/, () => 'No encuentro ese archivo. Aquí se puede leer `hoja_empresa`, `volcano-events`, `piedras.txt` y `plant-data.txt`, da igual en qué carpeta los tengas tú.', 'no se puede abrir la conexión', 'Error: cannot open the connection', 'R no encuentra el archivo. Revisa el nombre y la carpeta: con `setwd()` eliges la carpeta y con `file.choose()` buscas el archivo a mano.'],
  [/there is no package called ['‘“"]?([\w.]+)/, (m) => `Aquí no está el paquete \`${m[1]}\`. Ningún ejercicio lo necesita: quita esa línea.`, "no hay paquete llamado 'xlsx'", "Error: there is no package called 'xlsx'", 'Ese paquete no está instalado. Se instala una vez con `install.packages("xlsx")` y se carga en cada sesión con `library(xlsx)`.'],
  [/missing value where TRUE\/FALSE needed/, () => 'La condición del `if` o del `while` ha salido `NA`: hay un dato que falta o un cálculo sin resultado.', 'valor ausente donde TRUE/FALSE es necesario', 'Error: missing value where TRUE/FALSE needed'],
  [/argument is of length zero/, () => 'La condición del `if` está vacía. Casi siempre es una variable o una columna que no existe.', 'argumento tiene longitud cero', 'Error: argument is of length zero'],
  [/condition has length > 1/, () => 'Un `if` solo puede mirar un valor y le has dado un vector entero. Recórrelo con un `for` y usa `v[i]`.', null, 'Error in if (v > 0) : the condition has length > 1'],
  [/argument is not interpretable as logical/, () => 'La condición del `if` tiene que ser una comparación, algo que valga `TRUE` o `FALSE`.'],
  [/subscript out of bounds/, () => 'Pides una posición, fila o columna que no existe.', 'subíndice fuera de los límites', 'Error: subscript out of bounds'],
  [/incorrect number of dimensions/, () => 'Usas `[fila, columna]` en algo que no es una tabla. Un vector solo lleva un hueco: `v[2]`.', 'número incorreto de dimensiones', 'Error in v[1, 2] : incorrect number of dimensions'],
  [/\$ operator is invalid/, () => 'El `$` solo sirve con tablas y listas, y esto es un vector.', null, 'Error: $ operator is invalid for atomic vectors'],
  [/of type 'closure' is not subsettable|of type 'builtin' is not subsettable/, () => 'Usas una función como si fuera un vector. Las funciones llevan paréntesis `()`; los corchetes `[]` son para elegir elementos.', "objeto de tipo 'closure' no es subconjunto", "Error: object of type 'closure' is not subsettable"],
  [/'x' and 'y' lengths differ|arguments must have same length|variable lengths differ|all arguments must have the same length/, () => 'Los dos vectores tienen que tener la misma cantidad de datos. Compáralos con `length()`.', "longitudes de 'x' e 'y' difieren", "Error: 'x' and 'y' lengths differ"],
  [/plot\.new has not been called/, () => '`lines()`, `abline()` y `legend()` dibujan encima de una gráfica: antes hace falta un `plot()`.', 'plot.new no ha sido llamado aún', 'Error: plot.new has not been called yet'],
  [/'x' must be numeric/, () => 'Esa gráfica necesita números, no textos ni la tabla entera. Pásale una columna o un vector numérico.'],
  [/'height' must be a vector|'x' values must be positive/, () => 'Esa gráfica se hace con números ya contados: pásale el resultado de `table()` o de `tapply()`.'],
  [/need finite '.lim' values/, () => 'No hay nada que dibujar: los datos están vacíos o son todos `NA`.'],
  [/replacement has (\d+) rows?, data has (\d+)/, (m) => `La columna nueva tiene ${m[1]} datos y la tabla ${m[2]} filas: tienen que coincidir.`],
  [/replacement has length zero/, () => 'Guardas en el vector un resultado vacío. Mira qué vale lo que hay a la derecha del `=`.'],
  [/time limit/, () => 'Casi siempre es un `while` o un `repeat` cuya condición nunca cambia: dentro del bucle tiene que haber algo como `i = i + 1`.'],
  [/more columns than column names|did not have \d+ elements|no lines available/, () => 'El archivo no se separa como le has dicho. Revisa `sep` y `header`.'],
  // Avisos (no paran el script)
  [/NaNs produced/, () => 'Has pedido una cuenta sin resultado, como la raíz o el logaritmo de un número negativo. Sale `NaN`.', 'Se han producido NaNs', 'Warning: NaNs produced'],
  [/longer object length is not a multiple/, () => 'Operas con dos vectores de distinta longitud: R repite el corto y el resultado seguramente no es lo que quieres.', 'longitud de objeto mayor no es múltiplo de la longitud de uno menor', 'Warning: longer object length is not a multiple of shorter object length'],
  [/argument is not numeric or logical/, () => 'Le has pedido la media a algo que no son números. Si es una columna, puede que no se llame así: mira `names(tabla)`.', null, 'Warning: argument is not numeric or logical: returning NA'],
  [/NAs introduced by coercion/, () => 'Has convertido en número un texto que no lo es, y sale `NA`.', 'NAs introducidos por coerción', 'Warning: NAs introduced by coercion'],
  [/no non-missing arguments to (max|min)/, (m) => `Has pedido el \`${m[1]}\` de un vector vacío.`],
  [/number of items to replace/, () => 'Intentas guardar varios valores en un hueco donde cabe uno. En un bucle, usa `v[i]` a los dos lados.', 'el número de elementos a sustituir no es un múltiplo de la longitud del reemplazo', 'Warning: number of items to replace is not a multiple of replacement length'],
  [/only the first element will be used/, () => 'Le das un vector donde solo cabe un valor: R usa el primero.'],
  [/is not a graphical parameter/, () => 'Ese argumento no existe en las gráficas: revisa cómo se escribe (`main`, `xlab`, `ylab`, `col`, `type`, `lty`).'],
];

// Deja el mensaje de R en una línea, sin las coordenadas internas.
export const limpio = (mensaje) => mensaje.split('\n')[0].replace(/^<text>:\d+:\d+: /, '').replace(/ \(<(?:input|text)>.*$/, '');

// Explicación de un mensaje de R, o null si no lo conozco.
export function explica(mensaje, codigo = '', linea = null) {
  const m = limpio(mensaje);
  const lineas = codigo.split('\n');
  const contexto = {
    codigo, linea,
    texto: linea ? lineas[linea - 1] ?? '' : codigo,
    antes: linea ? lineas.slice(0, linea - 1).join('\n') : '',
  };
  for (const [patron, texto] of REGLAS) {
    const encaja = m.match(patron);
    if (encaja) return texto(encaja, contexto);
  }
  return null;
}

// Filas para la chuleta de errores.
export const TABLA = REGLAS.filter((r) => r[3]).map(([patron, texto, es, en, propia]) => ({
  en, es, explica: propia ?? texto(limpio(en.replace(/^(Error|Warning)[^:]*: ?/, '')).match(patron) ?? ['', 'x', ''], { codigo: '', antes: '', texto: '', linea: 1 }),
}));
