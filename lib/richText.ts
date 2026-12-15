// Markup that arrived written out as characters instead of tags.
//
// Lives here rather than inside RichTextEditor because that component is
// loaded lazily -- it carries Tiptap with it -- and a screen that only needs
// to read a stored value should not pull an editor into its bundle to do it.

export const LOOKS_LIKE_HTML = /<[a-z][\s\S]*>/i

/** A value stored as `&lt;p&gt;Hello&lt;/p&gt;` has no tags in it as far as
 *  anything can tell, so it is treated as plain typing and escaped again --
 *  and what the reader gets is the tags instead of the bold word somebody
 *  meant. Each save adds a layer, which is why it worsens on something as
 *  small as pressing space.
 *
 *  Decoding is kept **only when it turns the value into real markup**, so a
 *  sentence with a stray `&lt;` in it is left exactly as it was typed. The
 *  backend does the same thing when it saves and when it draws an email
 *  (src/api/v1/utils/emailRichText.js), so a record already holding the
 *  escaped form comes right without anybody opening it. */
export function decodeEscapedHtml(value: string) {
  if (LOOKS_LIKE_HTML.test(value)) return value

  let out = value
  // Five is far past anything real: each save added one layer, and the worst
  // seen carries two.
  for (let i = 0; i < 5; i += 1) {
    const next = out
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#0*39;/gi, "'")
      // Last, so &amp;lt; becomes &lt; on this pass and < on the next.
      .replace(/&amp;/gi, '&')
    if (next === out) break
    out = next
    if (LOOKS_LIKE_HTML.test(out)) return out
  }

  return value
}
