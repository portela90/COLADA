// Lee un albarán de aluminio desde una foto con Claude y devuelve los datos para la entrada.
// 3/12/2026: los albaranes largos (Grupal Art con 20+ coladas) no se leían: la respuesta se cortaba a mitad
// (max_tokens 1500) y salía error. Ahora hay sitio de sobra (4000), se pide JSON sin comentarios, se arreglan
// los fallos típicos (``` alrededor, comentarios //, comas de más) y, si aun así falla, se dice por qué.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const PROMPT = (provs: string[], hoy: string) => `Eres un asistente que lee albaranes de entrada de lingote de aluminio en la fundición MAPRI (Inyectametal, Abadiano). Lee la foto y devuelve SOLO un JSON válido (sin texto alrededor, sin \`\`\` y sin comentarios). Estos son los campos (lo que va detrás de // es la explicación, no lo copies):
{
 "proveedor": string|null,        // uno de: ${provs.join(", ")} (elige el que corresponda; Befesa Aluminio = BEFESA; aluminio la estrella = el de Estrella)
 "albaran": string|null,          // número de albarán del proveedor (p.ej. CEVA2601548, BEVA2601855, N1260968, 20260913)
 "fecha": "AAAA-MM-DD"|null,      // fecha de LLEGADA: la escrita a mano o la del sello 'MATERIAL RECIBIDO'. Si no hay, la del albarán
 "fecha_albaran": "AAAA-MM-DD"|null,
 "nave": "Nave 1"|"Nave 2"|null,  // escrita a mano: 'NAVE 1', 'N-1', 'N1' = Nave 1; 'N-2', 'NAVE 2' = Nave 2
 "aleacion": "AlSi9"|"AlSi12"|null, // AlSi9Cu3, AB 46000, EN AC-46000 = AlSi9. EN AC-47100, AlSi12, o 'AZUL' escrito a mano = AlSi12
 "externo": boolean,              // true si pone BASQUEPACK, BP o almacén externo (a mano o sello de Basquepack)
 "coladas": [{"colada": string, "kg": number|null, "fardos": number|null}],  // cada línea de colada. Los fardos son las 'Pilas' o 'Bultos'
 "kg": number|null,               // kilos totales del albarán
 "fardos": number|null,           // fardos totales: total de 'Pilas' o 'Bultos'. En Grupal Art cada línea 'Colada: A-xxxxxx/26-NN' es un fardo, pero si hay un número de fardos escrito a mano (p.ej. '29 FARDOS') usa ese; si el albarán sigue en otra hoja ('(sigue)') y no hay número a mano, pon null
 "sap": string|null,              // número SAP escrito a mano (empieza por 5005…)
 "notas": string|null,            // cualquier aviso útil y corto (p.ej. 'el albarán sigue en otra hoja', matrícula)
 "confianza": "alta"|"media"|"baja"
}
Los números en España usan punto para miles y coma para decimales: '24.797,00' = 24797. Hoy es ${hoy}; las fechas a mano tipo '4-9-26' son día-mes-año. Si algo no se lee, pon null; no inventes.`;

/* saca el JSON de la respuesta aunque venga con ``` , comentarios // o comas de más */
function sacaJSON(txt: string): unknown {
  const t = txt.replace(/```(?:json)?/gi, "");
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { /* sigue */ }
  try { return JSON.parse(m[0].replace(/\/\/[^\n"]*$/gm, "").replace(/,\s*([}\]])/g, "$1")); } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const ok = await sb.rpc("es_usuario");
    if (ok.error || ok.data !== true) return json({ error: "Sin acceso" }, 403);
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "Falta la clave ANTHROPIC_API_KEY en Supabase (Edge Functions → Secrets)." }, 500);
    const { image, mime, proveedores, hoy } = await req.json();
    if (!image) return json({ error: "Falta la foto" }, 400);
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("MODELO_ALBARAN") || "claude-sonnet-5",
        max_tokens: 4000,
        messages: [{ role: "user", content: [
          { type: "image", source: { type: "base64", media_type: mime || "image/jpeg", data: image } },
          { type: "text", text: PROMPT(proveedores || [], hoy || new Date().toISOString().slice(0, 10)) },
        ] }],
      }),
    });
    const out = await r.json();
    if (!r.ok) return json({ error: "Claude: " + (out?.error?.message || r.status) }, 502);
    const txt = (out.content || []).map((c: { text?: string }) => c.text || "").join("");
    const datos = sacaJSON(txt);
    if (!datos) {
      console.error("leer-albaran: respuesta sin JSON válido", out.stop_reason, txt.slice(0, 2000));
      const corto = out.stop_reason === "max_tokens";
      return json({ error: corto ? "El albarán es tan largo que la lectura se cortó. Rellena los datos a mano o haz la foto solo de la parte de arriba." : "No se pudo leer el albarán. Prueba con otra foto (recta, con luz y sin reflejos) o rellena los datos a mano.", raw: txt.slice(0, 2000) }, 422);
    }
    return json({ datos });
  } catch (e) {
    console.error("leer-albaran:", e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
