// Google Drive's public picture of one file (6.7a, 6.9.5). Works only when the file is shared by link.
export function driveThumb({ id, resourceKey }, width) {
  const url = new URL('https://drive.google.com/thumbnail')
  url.searchParams.set('id', id)
  url.searchParams.set('sz', `w${width}`)
  if (resourceKey) url.searchParams.set('resourcekey', resourceKey)
  return url.toString()
}
