# Atril de acordes

App web para preparar hojas de acordes: pegas una canción de cualquier web y la convierte en una hoja limpia, con transporte de tono, repeticiones resumidas, setlists, modo atril para tablet y exportación a PDF.

## Publicarla en GitHub Pages

1. Crea un repositorio nuevo en GitHub (por ejemplo `atril`).
2. Sube todos los archivos de esta carpeta tal cual, incluida la carpeta `fonts/`.
3. En el repositorio ve a **Settings → Pages**, en *Source* elige **Deploy from a branch**, rama `main` y carpeta `/ (root)`, y guarda.
4. En un minuto tendrás la app en `https://TU-USUARIO.github.io/atril/`.

No necesita servidor, ni instalar nada, ni compilar.

## Dónde se guardan las canciones

- **Sin configurar nada:** en el navegador del dispositivo (localStorage).
- **Con Google Drive:** cada persona pega su propio ID de cliente OAuth en la app, en *Ajustes → Biblioteca y copias → ID de cliente de Google* (se guarda solo en ese dispositivo). También puedes poner uno por defecto en `config.js` (`googleClientId`), pero entonces todos los que abran tu web usarán ese ID. La app mostrará "Toca para conectar Drive". Al conectar, guarda toda la biblioteca en un único archivo `atril-biblioteca.json` de tu Drive y la sincroniza sola en cada dispositivo donde entres con la misma cuenta.

Requisitos en Google Cloud Console (mismo proyecto del ID de cliente):
1. Activar **Google Drive API**.
2. En el ID de cliente, *Orígenes de JavaScript autorizados*: añadir `https://TU-USUARIO.github.io`.
3. Pantalla de consentimiento: permiso `https://www.googleapis.com/auth/drive.file` y, si está en modo *Prueba*, tu Gmail en *Usuarios de prueba*.

Nunca pongas el *secreto de cliente* en la app; solo hace falta el ID.

Además, en **Ajustes → Descargar copia (.txt)** tienes una copia en formato ChordPro que ocupa muy poco.

## Archivos

- `index.html`: la interfaz.
- `core.js`: lector de texto, transporte, simplificación y maquetación del PDF.
- `jspdf.umd.min.js`: librería jsPDF 2.5.1 (licencia MIT) para crear el PDF.
- `fonts/`: fuentes de Google Fonts (licencia SIL Open Font License).
