# FoodMap

FoodMap es una aplicación web pensada para descubrir restaurantes, cafés y otros lugares de comida cercanos al usuario. Está orientada especialmente a Caicedonia y funciona como una guía práctica, móvil y colaborativa.

La idea es sencilla: ver en el mapa qué lugares hay cerca, consultar su información, saber cómo llegar y permitir que la comunidad ayude a mantener los datos actualizados.

## ¿Qué ofrece?

- Mapa interactivo con lugares cercanos.
- Búsqueda por nombre y fichas básicas de cada local.
- Rutas para llegar a pie, en bicicleta o en vehículo.
- Acceso con correo y contraseña.
- Favoritos y guardado de información para uso sin conexión.
- Altas propuestas por usuarios, revisadas antes de publicarse.
- Corrección de ubicaciones y reporte de datos incorrectos.
- Panel de administración para moderar el contenido.

## Principios

FoodMap prioriza una experiencia ligera, clara y usable desde el teléfono. Se apoya en datos abiertos y en servicios que no requieren un costo mensual. La información cargada por la comunidad pasa por revisión antes de mostrarse como verificada.

El proyecto evita depender de APIs de pago y mantiene el tráfico del mapa dentro del propio servicio, para no exponer dominios externos desde el navegador.

## Enfoque técnico

La aplicación está construida con tecnologías web modernas: una interfaz responsive, mapas libres, una base de datos con soporte geoespacial y autenticación con correo y contraseña. El acceso remoto se realiza mediante un túnel HTTPS cuando se ejecuta localmente.

## Documentación

Este README es una presentación general del producto. Los detalles de arquitectura, despliegue, configuración y operación se mantienen en la documentación interna del proyecto.
