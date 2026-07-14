# Clean & Deco — Calculadora de precios

Aplicación web sin dependencias para calcular precios de venta, comparar contra la competencia y conservar un historial de cálculos.

## Abrir la aplicación

Abrí `index.html` en un navegador moderno. La calculadora, sus validaciones y el guardado de datos funcionan incluso sin conexión y sin instalar nada.

## Instalar como PWA

Por seguridad del navegador, la instalación PWA y el Service Worker requieren abrir los mismos archivos desde `https://` o desde un servidor local (`http://localhost`). Una vez visitada desde allí, usá la opción **Instalar aplicación** del navegador. La app cachea todos sus recursos y seguirá funcionando sin Internet.

## Uso de la calculadora

1. Indicá el costo y los litros de tu envase.
2. Ingresá el precio y litros del producto competidor.
3. Ajustá inflación y margen; ambos valores se guardan automáticamente.
4. El precio sugerido aplica el margen sobre el precio de venta: `costo / (1 - margen)`. La inflación ajusta costo y precio en la misma proporción.
5. Guardá los cálculos relevantes en el historial desde el botón principal.

## Estructura

```
CleanDeco-App/
├── index.html       Interfaz accesible
├── style.css        Diseño responsive
├── script.js        Cálculos, validaciones y LocalStorage
├── manifest.json    Configuración instalable PWA
├── sw.js            Cache offline
├── assets/          Logotipo y favicon SVG
└── icons/           Iconos PNG de 192 y 512 px
```

## Personalización

- **Colores:** modificá las variables al inicio de `style.css` (`--ivory`, `--graphite`, `--accent`).
- **Margen inicial:** cambiá `DEFAULTS.margin` en `script.js`.
- **Inflación inicial:** cambiá `DEFAULTS.inflation` en `script.js`.
- Los valores que el empleado ingresa prevalecen sobre esos valores iniciales y se guardan en el navegador.
