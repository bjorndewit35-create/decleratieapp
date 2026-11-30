// Supabase Edge Function: adres-suggesties en kortste route via Google Maps.
// De API-sleutel blijft op de server (secret GOOGLE_MAPS_API_KEY).
// Alleen ingelogde gebruikers kunnen deze functie aanroepen (JWT-controle van Supabase).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const key = Deno.env.get("GOOGLE_MAPS_API_KEY");
  if (!key) return json({ error: "GOOGLE_MAPS_API_KEY ontbreekt" }, 500);

  let body: { action?: string; input?: string; sessionToken?: string; origin?: string; destination?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Ongeldige aanvraag" }, 400);
  }

  if (body.action === "autocomplete") {
    const input = (body.input ?? "").trim();
    if (input.length < 3) return json({ suggestions: [] });
    const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
      body: JSON.stringify({
        input,
        languageCode: "nl",
        includedRegionCodes: ["nl", "be", "de"],
        sessionToken: body.sessionToken,
      }),
    });
    if (!res.ok) return json({ error: "Adres zoeken mislukt" }, 502);
    const data = await res.json();
    const suggestions: string[] = (data.suggestions ?? [])
      .map((s: { placePrediction?: { text?: { text?: string } } }) => s.placePrediction?.text?.text)
      .filter(Boolean);
    return json({ suggestions });
  }

  if (body.action === "route") {
    if (!body.origin || !body.destination) return json({ error: "Start- en eindadres zijn verplicht" }, 400);
    const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
      },
      body: JSON.stringify({
        origin: { address: body.origin },
        destination: { address: body.destination },
        travelMode: "DRIVE",
        computeAlternativeRoutes: true,
        languageCode: "nl-NL",
        units: "METRIC",
      }),
    });
    if (!res.ok) return json({ error: "Route berekenen mislukt" }, 502);
    const data = await res.json();
    const routes: { distanceMeters?: number }[] = data.routes ?? [];
    const distances = routes.map((r) => r.distanceMeters ?? 0).filter((d) => d > 0);
    if (distances.length === 0) return json({ error: "Geen route gevonden tussen deze adressen" }, 404);
    // Kortste afstand van de voorgestelde routes, afgerond op 0,1 km
    const km = Math.round(Math.min(...distances) / 100) / 10;
    return json({ km, alternatives: distances.length });
  }

  return json({ error: "Onbekende actie" }, 400);
});
