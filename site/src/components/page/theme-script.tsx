// Sets data-theme before first paint: stored choice, then light (03 section 6.1).
// prefers-color-scheme is not read until dark is approved (U-2b, ticket P5-T).
const script = `(function(){var t="light";try{var s=localStorage.getItem("theme");if(s==="light"||s==="dark")t=s}catch(e){}document.documentElement.setAttribute("data-theme",t)})()`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
