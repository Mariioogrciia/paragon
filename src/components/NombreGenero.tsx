import { useLocale } from "next-intl";
import { nombreGenero } from "@/lib/generosPlataformas";

/** Un género de IGDB en el idioma de la página (ver lib/generosPlataformas.ts). */
export function NombreGenero({ genero }: { genero: string }) {
  const idioma = useLocale();
  return <>{nombreGenero(genero, idioma)}</>;
}
