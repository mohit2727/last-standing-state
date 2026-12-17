let regionNames: Intl.DisplayNames | null = null;

function formatCountryCode(code: string): string {
  try {
    if (!regionNames) {
      regionNames = new Intl.DisplayNames(["en"], { type: "region" });
    }
    return regionNames.of(code) || code;
  } catch {
    return code;
  }
}

export interface OriginGeo {
  country: string;
  region: string | null;
  label: string;
}

export function resolveOriginGeo(request: Request): OriginGeo {
  const cf = (request as Request & {
    cf?: {
      country?: string;
      region?: string;
      regionCode?: string;
    };
  }).cf;

  const rawCountry =
    typeof cf?.country === "string" && /^[A-Z]{2}$/.test(cf.country)
      ? cf.country
      : "IN";

  const rawRegion =
    typeof cf?.region === "string" && cf.region.trim().length > 0
      ? cf.region.trim()
      : null;

  // For visitors inside India, show their Indian state/region when Cloudflare provides it;
  // for international visitors, show their country name.
  let label = "India";
  if (rawCountry === "IN") {
    label = rawRegion || "India";
  } else if (rawCountry !== "XX" && rawCountry !== "T1") {
    label = formatCountryCode(rawCountry);
  }

  return {
    country: rawCountry,
    region: rawRegion,
    label,
  };
}
