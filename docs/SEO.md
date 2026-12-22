# Posicionamiento web — elcomerciantedigital.com

> Arrancado el 02-12-2026. Objetivo: que los vendedores de MercadoLibre Venezuela nos encuentren en Google, Bing,
> YouTube y en los asistentes de IA (ChatGPT, Perplexity, Gemini) cuando buscan cómo vender, comisiones, envío gratis, etc.

## Reglas (para no recibir sanciones)

- **Nada de trampas:** sin texto escondido, sin repetir palabras clave, sin comprar enlaces ni reseñas, sin granjas de
  enlaces ni "intercambio de enlaces". Google lo castiga (manual action) y es lo único que puede hundir el dominio.
- **Contenido que ayuda de verdad** (Google "helpful content"): cada guía responde una búsqueda real, con datos del sistema.
  Nada de artículos en masa escritos por IA sin revisar.
- **MercadoLibre:** decimos "No somos parte de MercadoLibre" (pie de las páginas nuevas). Nunca usar su logo, sus colores
  ni frases que sugieran que somos oficiales o socios. El nombre se usa solo para describir con qué funciona.
- **Tasa:** en páginas públicas y palabras clave solo la **tasa BCV** (oficial). No posicionar "dólar paralelo".
- **Datos estructurados** solo con lo que se ve en la página (precios reales de lib/planes.ts, preguntas que están
  escritas en la página). Nunca estrellas/reseñas inventadas.
- **Redes y directorios:** un perfil por sitio, con datos reales. Nada de cuentas falsas ni comentarios propios
  haciéndose pasar por clientes.

## Fase 1 — técnica (EN PRODUCCIÓN 02-12, nginx de la raíz aplicado: snippets/ecd_seo.conf, copia previa /root/ecd-nginx-antes-seo.conf)

| Qué | Dónde |
|---|---|
| `robots.txt` por dominio (raíz abierta + sitemap; app solo páginas públicas; staging cerrado) | `app/robots.ts` |
| `sitemap.xml` (raíz + guías) | `app/sitemap.ts` |
| `llms.txt` para asistentes de IA | `app/llms.txt/route.ts` |
| Metadatos, canónica en la raíz y vista previa al compartir | `lib/seo.tsx` → `metaPublica()` |
| Datos estructurados: Organización (inicio), Producto con precios + Preguntas (precios), Artículo + Migas + Preguntas (guías), App web (calculadora) | `lib/seo.tsx` + cada página |
| «Cómo funciona»: UNA página con todo el sistema y capturas (pedido del dueño: no una página por servicio). La calculadora se quitó (no le gustó): /calculadora redirige aquí | `/como-funciona` |
| Guías (6) | `/guias`, contenido en `lib/guias.ts` |
| Tasa BCV con texto y título para buscadores | `/tasa` |
| Enlaces internos: menú y pie con Guías / Calculadora / Tasa | inicio, precios, páginas nuevas |

### nginx del dominio raíz (lo aplica el dueño en el VPS — producción)

Hoy el dominio raíz solo deja pasar `/`, `/inicio`, `/despegue`, `/fundadores` y estáticos; lo demás hace 302 a la
portada. Hay que dejar pasar también las páginas públicas nuevas. Crear `/etc/nginx/snippets/ecd_seo.conf`:

```nginx
# Posicionamiento web (02-12-2026): páginas públicas servidas en la raíz de elcomerciantedigital.com
location ~ ^/(como-funciona|precios|calculadora|tasa|guias|guias/[a-z0-9-]+|soluciones|soluciones/[a-z0-9-]+|aprende|comunidad|videos|robots\.txt|sitemap\.xml|llms\.txt)$ {
    include snippets/ecd_proxy.conf;
}
location ^~ /api/public/tasa/ {
    include snippets/ecd_proxy.conf;
}
```

y agregar `include snippets/ecd_seo.conf;` dentro del `server { ... }` de `elcomerciantedigital.com` (el de 443),
**antes** del bloque que redirige todo a la portada. Luego `nginx -t && systemctl reload nginx`.
Orden: primero el deploy del código, después nginx (si se hace al revés, /precios en la raíz sirve la versión vieja
sin canónica, que no rompe nada pero conviene evitar).

## Fase 2 — dar de alta

**Estado 02-12:** Search Console VERIFICADO (propiedad de dominio, TXT `google-site-verification` en Cloudflare),
sitemap enviado («Correcto», 12 páginas), indexación pedida para `/`, `/como-funciona`, `/precios`, `/guias`.
Bing: falta que el dueño entre con Google en bing.com/webmasters y elija «Importar desde Google Search Console».
Redes (Instagram, TikTok, YouTube) en Search Console: las conecta el dueño desde «Descripción general» (pide iniciar
sesión en cada red). Perfiles oficiales en `lib/seo.tsx` → `REDES` (van en `sameAs` y en el pie).

1. **Google Search Console** → https://search.google.com/search-console → "Agregar propiedad" → **Dominio** →
   `elcomerciantedigital.com`. Te da un registro TXT: en Cloudflare → DNS → Agregar registro TXT en `@` con ese valor.
   Volver y "Verificar". Luego **Sitemaps** → `https://elcomerciantedigital.com/sitemap.xml` → Enviar.
   Después "Inspección de URLs" → pegar `/`, `/calculadora`, `/guias` → "Solicitar indexación".
   ⚠️ El TXT de verificación NO toca los TXT de correo (`v=spf1 -all`, DMARC): es uno más.
2. **Bing Webmaster Tools** → https://www.bing.com/webmasters → "Importar desde Google Search Console" (1 clic, ya
   queda verificado y con el sitemap). Bing alimenta Bing, Yahoo, DuckDuckGo, Copilot y la búsqueda de ChatGPT.
3. **Cloudflare** → Seguridad → Bots: revisar que **no** esté activado "Bloquear bots de IA" si queremos salir en
   ChatGPT/Perplexity (hoy el robots.txt de Cloudflare solo agrega señales de contenido, no bloquea).
4. **Google Analytics / Cloudflare Web Analytics** (opcional): Cloudflare Web Analytics es gratis, sin cookies y sin
   aviso de cookies; se prende en el panel de Cloudflare sin tocar código.

## Fase 3 — contenido (lo más importante a mediano plazo)

- **Ritmo:** 1 guía nueva por semana (mejor 4 buenas al mes que 20 flojas). Se agregan en `lib/guias.ts`.
- **Próximas guías** (búsquedas con intención de vendedor):
  1. Cómo hacer buenas fotos para MercadoLibre (con el celular)
  2. Cómo escribir el título de una publicación en MercadoLibre
  3. Promociones en MercadoLibre Venezuela: cuáles conviene usar
  4. Cómo despachar por ZOOM y TEALCA con MercadoEnvíos (paso a paso)
  5. Cómo calificar a los compradores en MercadoLibre Venezuela
  6. Qué vender en MercadoLibre Venezuela: cómo encontrar productos con demanda (Radar)
  7. Cómo manejar un reclamo en MercadoLibre sin perder reputación
  8. Respuestas automáticas en MercadoLibre: cómo funcionan y cuándo usarlas
- **YouTube** (segundo buscador del mundo, más rápido de posicionar que Google): un video corto por guía, con el
  mismo título, la descripción con el enlace a la guía y capítulos. Los videos del Programa Despegue ya existen
  (lista PLECJe7v2_uYU): ponerles en la descripción el enlace a `elcomerciantedigital.com/despegue`.
- **Reels/TikTok:** el mismo video en vertical, 30–60 s, con "link en la bio" → calculadora (Instagram sin enlaces
  hasta el 30-12).

## Fase 4 — autoridad y alcance

- **Perfiles con enlace al sitio** (uno por sitio, datos reales): YouTube, TikTok, Facebook (página), Instagram (al
  levantarse la restricción), LinkedIn (página de empresa), Telegram (ya está).
- **Directorios de software (revisado 22-12-2026 en sus propias reglas): NO sirven.** SaaSHub no acepta productos que no
  estén en inglés; AlternativeTo exige inglés, rechaza lo hecho para un solo país y sus enlaces son nofollow. No insistir.
- **Hecho 22-12:** la página de Facebook «Comerciante Digital» tiene la web con descripción en Información → Enlaces.
- **Comunidades:** grupos de Facebook de vendedores de MercadoLibre Venezuela, r/vzla. Regla: aportar (responder dudas
  con la calculadora o una guía), no pegar publicidad. Leer las reglas de cada grupo antes de compartir enlaces.
- **Testimonios reales** con permiso de cada cliente, en la portada (no inventados, ver regla de textos).
- **Colaboraciones:** creadores de contenido de emprendimiento/ML en Venezuela; entrevistas o lives, enlace a la
  calculadora (herramienta gratis = fácil de recomendar).

## Medición (una vez al mes)

Search Console → Rendimiento: búsquedas que traen impresiones. Las que tienen muchas impresiones y pocos clics →
mejorar título/descripción. Las que aparecen en posición 8–20 → escribir más sobre ese tema o mejorar la guía.
Resultados esperables: primeras apariciones en 2–6 semanas; tráfico fuerte en 3–6 meses.


## 19-12-2026 — Páginas por función, ruta de aprendizaje y comunidad

- `/soluciones` (sistema para vendedores) + `/soluciones/<slug>` (lib/soluciones.ts: IA, despachos ZOOM/TEALCA, inventario, pagos de MercadoEnvíos), `/aprende` (las guías en orden), `/comunidad` (grupo de Telegram) y la guía `como-rastrear-envio-zoom-tealca`.
- Se agregaron a `RUTAS_PUBLICAS`, sitemap, llms.txt, proxy.ts y al snippet de nginx de la raíz (regex de arriba).
- Chats (WhatsApp/Instagram/Messenger) NO tiene página: no está abierto a clientes hasta la revisión de Meta.
- **IndexNow (Bing, Yandex y otros; Google no lo usa):** clave pública `b6845396bee8b4602268e7285fe0d5c4`, servida por nginx en
  `https://elcomerciantedigital.com/b6845396bee8b4602268e7285fe0d5c4.txt` (snippets/ecd_seo.conf; copia previa
  /root/ecd_seo.conf.antes-soluciones). Al publicar páginas nuevas o cambiadas:
  `curl -X POST https://api.indexnow.org/indexnow -H "Content-Type: application/json" -d '{"host":"elcomerciantedigital.com","key":"<clave>","keyLocation":"https://elcomerciantedigital.com/<clave>.txt","urlList":["https://elcomerciantedigital.com/…"]}'` → 200/202 = aceptado.
  Primer envío 19-12: las 8 páginas nuevas + guías, cómo funciona, precios, inicio y sitemap (202).
- Google: pedir la indexación a mano en Search Console (inspeccionar URL → Solicitar indexación).
