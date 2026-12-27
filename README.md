# Erre que erre

Web para aprender R haciendo ejercicios: **https://cufabit.github.io/erre-que-erre/**

Son 67 ejercicios ordenados de menos a más, desde una suma hasta un examen entero. Cada uno se hace en tu ordenador con R o RStudio: descargas la plantilla, la completas, la guardas y sueltas el archivo en la web. La web lo ejecuta en tu propio navegador, te dice qué está bien y qué falla, y suma los puntos.

| Tamaño | Puntos |
| --- | --- |
| Corto | 10 |
| Medio | 20 |
| Largo | 40 |
| Simulacro de examen | 80 |

Cada fallo resta un 10 % y cada pista un 15 %, sin bajar de la mitad. Si miras la solución, ese ejercicio ya no da puntos. Cada ejercicio cuenta una sola vez.

Las soluciones están en este repositorio, así que quien quiera hacer trampas puede. El podio es para picarse, no para poner nota.

## Conectar el podio

Sin podio la web funciona igual, pero los puntos se quedan en cada navegador. Para compartirlos hace falta un proyecto gratuito de Supabase:

1. Entra en [supabase.com/dashboard](https://supabase.com/dashboard) y crea un proyecto con **New project**. Ponle el nombre que quieras, genera la contraseña con el botón y elige una región de Europa. El resto se deja como viene. Tarda un par de minutos.
2. En el menú de la izquierda abre **SQL Editor** y pega entero [`supabase/esquema.sql`](supabase/esquema.sql).
3. Al principio del texto cambia `PON-AQUI-TU-CODIGO` por el código que repartirás a tu grupo y pulsa **Run**. Tiene que salir «Success. No rows returned». Hazlo solo ahí: no subas el código del grupo a GitHub.
4. Pulsa **Connect**, arriba, y copia la **Project URL** y la **Publishable key** (empieza por `sb_publishable_`). También están en Settings > API Keys.
5. Escribe los dos valores en [`js/config.js`](js/config.js).

Esos dos valores son públicos y no pasa nada por publicarlos: con ellos solo se puede entrar, apuntar puntos y leer el podio. La clave que empieza por `sb_secret_` no se pone en ningún sitio.

Supabase pausa los proyectos gratuitos que pasan una semana casi sin uso. Si un día el podio no carga, entra en el panel y reactívalo: los puntos siguen ahí.

Para cambiar el código del grupo, vuelve a ejecutar `esquema.sql` con el nuevo. Al final de ese archivo están las órdenes para cambiar un PIN olvidado, quitar a alguien o poner el podio a cero.

## Cómo está hecha

| Carpeta | Qué hay |
| --- | --- |
| `ejercicios/` | Los enunciados, plantillas, soluciones y comprobaciones, un archivo por tramo del río |
| `r/corrector.R` | Ejecuta el script del alumno y la solución y los compara |
| `js/`, `css/`, `img/` | La web, sin librerías ni compilación |
| `datos/` | Las tablas que usan los ejercicios, recortadas a lo necesario |
| `supabase/` | La base de datos del podio |
| `pruebas/` | Las pruebas |

R se ejecuta en el navegador con [webR](https://docs.r-wasm.org/webr/latest/). Los archivos de los alumnos no salen de su ordenador: al podio solo llegan el apodo, el PIN, que se guarda cifrado, y qué ejercicios lleva hechos cada uno, con sus fallos y pistas.

El corrector no mira si el script es igual que la solución, sino si llega a los mismos resultados. Después lo repite con otros datos para detectar respuestas escritas a mano.

### Añadir un ejercicio

Se escribe en el archivo de su tramo, copiando la forma de cualquier otro. El corrector entiende estas comprobaciones: `valor`, `usa`, `usa_alguna`, `no_usa`, `cumple`, `funcion`, `imprime`, `grafico`, `recta`, `leyenda` y `paneles`; están explicadas en `r/corrector.R`. Después:

    node supabase/genera.mjs                      # apunta los puntos nuevos en esquema.sql
    node pruebas/prueba.mjs "ruta/a/Rscript"      # prueba todos los ejercicios

Si el podio está conectado, hay que volver a ejecutar `esquema.sql` para que cuente el nuevo.

### Verla en local

    node pruebas/servidor.mjs

Y abre http://localhost:4173.
