type Art = "sprout" | "drops" | "coins" | "seeds" | "market" | "luck" | "book";
/* Pixel items on a shared 24 × 24 grid: crisp at every HUD scale. */
export function GardenGlyph({name}: {name: Art}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" shapeRendering="crispEdges">
    {name === "sprout" && <>
      <path fill="#66452e" d="M3 15h18v5h-3v2H6v-2H3z"/><path fill="#bb8751" d="M3 15h18v3H3z"/>
      <path fill="#316346" d="M11 9h3v7h-3zM3 4h6v2h3v6H7v-2H4V8H3zM19 2h3v5h-2v3h-3v2h-4V7h2V4h4z"/>
      <path fill="#9bd15f" d="M4 4h5v2h3v2H8V6H4zM17 4h2V2h3v3h-3v2h-2z"/>
    </>}
    {name==="drops" && <><path fill="#245c77" d="M11 1h3v4h2v3h2v3h2v7h-2v3h-3v2H8v-2H5v-3H3v-7h2V8h3V5h3z"/><path fill="#58b9e3" d="M11 5h3v3h2v4h2v5h-2v3H8v-2H6v-6h2V9h3z"/><path fill="#cfedfa" d="M8 11h3v4H9v2H7v-4h1z"/></>}
    {name==="coins" && <><path fill="#87602d" d="M7 3h10v2h3v3h2v10h-3v3H6v-2H3v-3H1V9h2V6h4z"/><path fill="#e2a83b" d="M7 5h10v2h3v8h-2v3H6v-2H4V9h3z"/><path fill="#ffe289" d="M7 5h9v2H8v2H5v4H3V9h2V7h2zM11 8h4v7h-4z"/><path fill="#bf7a30" d="M15 9h2v7h-3v-2h1z"/></>}
    {name==="seeds" && <><path fill="#59462d" d="M5 1h14v4h1v3h1v13h-3v2H6v-2H3V8h1V5h1z"/><path fill="#ddad63" d="M6 3h12v3H6zM5 8h14v12H5z"/><path fill="#fff0b9" d="M6 10h12v8H6z"/><path fill="#50854a" d="M8 13h3v2H8zM13 11h3v3h-2v2h-3v-3h2z"/></>}
    {name==="market" && <><path fill="#6b482e" d="M2 7h20v4h-2v9h2v2H2v-2h2v-9H2z"/><path fill="#d9a567" d="M6 11h12v7H6z"/><path fill="#fff0c0" d="M5 2h14v2h2v3h2v4H1V7h2V4h2z"/><path fill="#c75a3c" d="M5 2h3v5H6v4H2V7h2V4h1zM12 2h3v5h1v4h-5V7h1z"/><path fill="#84ac52" d="M7 14h3v3H7z"/><path fill="#e8b33f" d="M12 13h4v4h-4z"/></>}
    {name==="luck" && <><path fill="#386344" d="M4 3h6v2h4V3h6v2h2v5h-3v3h2v5h-3v2h-4v-2h-2v4H9v-6H7v2H3v-2H1v-5h3V9H2V5h2z"/><path fill="#7baa50" d="M4 5h6v4H6V8H4zM15 5h5v4h-4v2h-2V7h1zM4 12h6v3H5v1H3v-3h1zM13 12h5v2h1v3h-4v-2h-2z"/><path fill="#cfde83" d="M5 5h4v2H5zM15 5h4v2h-4z"/></>}
    {name==="book" && <><path fill="#43533c" d="M2 3h8v2h4V3h8v17h-7v2H9v-2H2z"/><path fill="#f5df9d" d="M4 5h5v2h2v12H9v-2H4zM14 7h2V5h4v12h-5v2h-1z"/><path fill="#a48b5a" d="M5 9h3v1H5zM16 9h3v1h-3zM16 12h2v1h-2z"/></>}
  </svg>;
}
