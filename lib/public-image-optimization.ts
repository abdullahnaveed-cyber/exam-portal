// The optimizer is only used for public, versioned settings media, never draft/private APIs.
export function optimizableSiteImage(src:unknown):src is string {
 return typeof src==='string'&&/^\/media\/(?:heroImage|storyImage|logoImage|footerLogoImage|faviconImage|step[123]Image)\?v=\d{1,20}$/.test(src);
}
