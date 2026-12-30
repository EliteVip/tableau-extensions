# Hourly Clock Chart · 1.3.1

Una extensión de visualización radial para Tableau. Distribuye una medida numérica entre intervalos horarios y permite personalizar el rango, el título, los colores y el formato del gráfico.

## Demostración

[Ver la demostración de ventas ficticias](https://elitevip.github.io/tableau-extensions/hourly-clock-chart/index.html?demo=1).

Los valores de demostración son inventados y no se conectan con Tableau. La configuración de la demostración se mantiene únicamente durante la sesión de la página.

## Uso en Tableau

- Compatibilidad prevista: Tableau Desktop 2025.1 y posteriores compatibles con Extensions API 1.13.0.
- Desde una hoja, abre **Marcas → Extensiones de visualización → Agregar extensión → Acceder a extensiones locales**.
- Selecciona `Hourly_Clock_Chart.trex`.
- Arrastra una dimensión de Hora (entero de 0 a 23 recomendado) y una Medida numérica aditiva, por ejemplo SUM(Ventas) o SUM(Unidades).
- En la tarjeta **Marcas**, abre el menú de la extensión y selecciona **Formato de extensión** (Format Extension). Se abrirá un diálogo propio de la extensión. También puedes utilizar el engranaje del gráfico.
- Elige los ajustes y pulsa **Aplicar**. La configuración se guarda con el libro de Tableau, no en el servidor de alojamiento.
- Antes de publicar en Tableau Server/Cloud, habilita la URL concreta del manifiesto en la lista de extensiones permitidas y verifica la política de seguridad.

## Opciones de formato

- **Rango y escala:** horas inicial y final, tamaño máximo de los sectores.
- **Colores y sectores:** paletas predeterminadas, degradado o color único personalizado, opacidad y bordes.
- **Título, fuente y fondo:** texto, alineación, tamaño, color, negrita, visibilidad, familia tipográfica y fondo transparente o sólido.
- **Horas y marcas:** formato horario, tamaño y color de etiquetas, marcas y centro.
- **Valores, leyenda y controles:** valores dentro de los sectores cuando hay espacio suficiente, leyenda de color, texto del rango, información al pasar el ratón y engranaje.

Para volver a los ajustes originales, utiliza **Restablecer** y luego **Aplicar**.

## Alojamiento

Estos son archivos estáticos. No requieren Python, Node.js, una base de datos ni un backend. Mantén su estructura de carpetas:

```
hourly-clock-chart/
├── index.html
├── app.js
├── core.js
├── style.css
├── Hourly_Clock_Chart.trex
├── SHA256SUMS.txt
├── README.md
└── lib/
    ├── tableau.extensions.1.13.0.js
    └── LICENSE-tableau.txt
```

El manifiesto apunta a la dirección HTTPS pública indicada en la demostración (sin el parámetro demo). Si se aloja en otro lugar, actualiza únicamente la URL del manifiesto y vuelve a agregarlo a Tableau.

Para actualizar desde una versión anterior, publica todos los archivos de esta carpeta en un mismo commit. Cuando termine el despliegue de GitHub Pages, vuelve a agregar la extensión a la hoja con el nuevo archivo .trex para que Tableau lea la declaración del menú Formato de extensión. Guarda una copia del libro antes de retirar la versión anterior; si es necesario, vuelve a asignar sus campos y opciones.

## Privacidad y seguridad

- No se incluyen datos reales, credenciales, archivos de Tableau ni información de organizaciones o clientes.
- La aplicación utiliza la API de datos resumidos de la hoja; no solicita permiso de acceso completo a datos subyacentes. Tableau entrega los datos visibles de la hoja y la aplicación procesa únicamente la dimensión horaria y la medida seleccionadas.
- Los datos se agregan en memoria a un máximo de 24 grupos horarios y se usan para dibujar la visualización. No se escriben en almacenamiento del navegador, archivos ni registros de telemetría.
- Solo se guardan las preferencias de visualización en la configuración del libro, mediante la API de Tableau. El diálogo de formato intercambia únicamente preferencias de visualización con la página principal y no consulta los datos de la hoja. La demostración funciona sin solicitar datos.
- No se usan dependencias remotas, rastreadores, anuncios, solicitudes de red propias, ni llamadas directas a bases de datos.
- La política CSP del documento bloquea interfaces de conexión como fetch, XMLHttpRequest, WebSocket y sendBeacon; también bloquea objetos, formularios, marcos internos, imágenes y scripts no autorizados. La comunicación normal con Tableau mediante su SDK utiliza mensajes entre ventanas.
- Los tres archivos JavaScript están fijados mediante SHA-256 en CSP y SRI; la hoja CSS también utiliza SRI. Los hashes de esta versión se incluyen en `SHA256SUMS.txt`. Los datos y las etiquetas procedentes de Tableau se muestran mediante elementos de texto, sin interpretar HTML.
- Si modificas un archivo JavaScript o CSS en una versión nueva, recalcula los valores SHA-256 en base64 y actualiza los correspondientes atributos integrity del HTML; para JavaScript, actualiza también las huellas en script-src de la CSP. Recalcula el listado de verificación. Evita modificar los archivos de una versión ya aprobada.

Estas medidas no convierten un alojamiento público en un entorno infalible: quien pueda reemplazar el HTML también podría reemplazar sus hashes y su política CSP. GitHub Pages puede registrar metadatos de las solicitudes. Utiliza HTTPS, MFA y controles de publicación; no conectes datos sensibles sin la autorización de tu organización.

## Geometría

La primera hora del rango se sitúa arriba. Cada sector empieza en su hora, se centra en la media hora y termina en la siguiente marca; el borde exterior se construye con dos arcos, conservando tres puntos. Los rangos atraviesan medianoche y pueden abarcar entre una y 24 horas.

El SDK original de Tableau 1.13.0 se distribuye sin cambios con su licencia MIT en `lib/`.

- [Documentación oficial de Extensions API](https://tableau.github.io/extensions-api/)
- [Repositorio oficial del SDK](https://github.com/tableau/extensions-api/tree/v1.13.0)

## Verificación de esta versión

La revisión 1.3.1 corrige la lectura de los valores de Tableau mediante las propiedades públicas de la clase DataValue del SDK. Se reprodujo el problema con 24 filas ficticias y se verificó que sus horas y medidas se procesan correctamente después de la corrección.

Se verificó el gráfico en Chromium, incluida la configuración, la agregación mediante una API de Tableau simulada, la invocación simulada del menú Formato de extensión y la comunicación de los ajustes del diálogo. En el mismo navegador se comprobó el bloqueo de una solicitud de red y el rechazo de un JavaScript modificado que no coincidía con su hash. Falta comprobar el manifiesto y la política CSP directamente en Tableau Desktop/Server antes de utilizar información de producción.
