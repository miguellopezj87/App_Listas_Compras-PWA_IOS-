# Versión PWA para iOS (iPhone / iPad) — App Listas de Compras

Esta carpeta (`pwa_ios`) contiene la réplica completa de la aplicación Android en formato **PWA instalable (Progressive Web App)** con almacenamiento local offline (`IndexedDB`) y caché sin conexión (`Service Worker`).

## Cómo instalarla en tu iPhone (gratis y sin Mac)

### Paso 1: Publicar la carpeta por HTTPS (requerido por iOS para modo offline)
Elige la opción más cómoda:
- **Opción rápida (Netlify Drop)**:
  1. Entra a [https://app.netlify.com/drop](https://app.netlify.com/drop) desde tu PC.
  2. Arrastra la carpeta `C:\App_Listas_Compras\pwa_ios` a la página.
  3. Te entregará una URL `https://...netlify.app` lista para usar.
- **Opción permanente (GitHub Pages)**:
  1. Sube el contenido de `pwa_ios` a un repositorio en GitHub.
  2. En **Settings → Pages**, activa la publicación desde la rama `main`.

### Paso 2: Instalarla en el iPhone como aplicación
1. Abre la URL HTTPS desde **Safari** en el iPhone.
2. Pulsa el botón **Compartir** (cuadrado con flecha hacia arriba en la barra inferior).
3. Selecciona **"Agregar a pantalla de inicio"** (*Add to Home Screen*) y pulsa **Agregar**.
4. Listo: aparecerá con el ícono de la canasta en tu pantalla de inicio, abrirá a pantalla completa sin barras de Safari y funcionará **sin internet** dentro del supermercado.

## Credenciales iniciales
- **Usuario**: `admin`
- **Contraseña**: `123`
