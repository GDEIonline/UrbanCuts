# Avisos por WhatsApp a los barberos

La página manda un WhatsApp al barbero cuando le reservan, cancelan o reprograman un turno.
Usa la API oficial de WhatsApp (Meta). Hasta que esté configurada, no se envía nada
(cada intento queda registrado en la tabla `whatsapp_log` como `skipped`).

## 1. Cuenta y número
1. Entrá a developers.facebook.com → **Create app** → tipo **Business** → agregá el producto **WhatsApp**.
2. Asociala al portfolio comercial de UrbanCuts (Meta Business) y agregá el número del negocio.
   Tiene que ser un número que **no** esté usando la app de WhatsApp común (o migrarlo).
3. Cargá un medio de pago en WhatsApp Manager (los avisos se cobran por mensaje).

## 2. Plantillas (WhatsApp Manager → Plantillas de mensajes → Crear)
Categoría **Utilidad**, idioma **Español (ARG)**, sólo cuerpo de texto:

| Nombre | Texto |
|---|---|
| `urbancuts_reserva` | Nueva reserva en UrbanCuts: {{1}} reservó {{2}} el {{3}} a las {{4}} h. Revisá tu agenda en el panel. |
| `urbancuts_cancelacion` | Turno cancelado en UrbanCuts: {{1}} canceló su turno del {{2}} a las {{3}} h. Revisá tu agenda en el panel. |
| `urbancuts_reprogramacion` | Turno reprogramado en UrbanCuts: {{1}} pasó su turno del {{2}} al {{3}}. Revisá tu agenda en el panel. |

Esperá a que las tres figuren como **Aprobada**.

## 3. Token permanente
Configuración del negocio → Usuarios → **Usuarios del sistema** → agregar (admin) →
asignarle la app y la cuenta de WhatsApp → **Generar token** con los permisos
`whatsapp_business_messaging` y `whatsapp_business_management`, sin vencimiento.

## 4. Cargar en Cloudflare (urbancuts → Settings → Variables and Secrets)
- `WHATSAPP_TOKEN` → el token (tipo **Secret**)
- `WHATSAPP_PHONE_ID` → el "Phone number ID" que figura en WhatsApp → API Setup
- `WHATSAPP_LANG` (opcional) → `es_AR` por defecto

## 5. Cada barbero
Panel → Ajustes → Barberos: cargar su WhatsApp y dejar tildado "Avisarle por WhatsApp".
