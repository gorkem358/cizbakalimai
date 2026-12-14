import { useEffect } from 'react'

export interface SeoProps {
  title: string
  description: string
  path?: string
  image?: string
  noIndex?: boolean
}

const SITE_NAME = 'ÇizBakalım AI'
const DEFAULT_IMAGE = '/og.jpg'

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  el.href = href
}

export function Seo({
  title,
  description,
  path = '/',
  image = DEFAULT_IMAGE,
  noIndex = false,
}: SeoProps) {
  useEffect(() => {
    const origin = window.location.origin
    const url = `${origin}${path}`
    const imageUrl = image.startsWith('http') ? image : `${origin}${image}`
    const fullTitle = title === SITE_NAME ? title : `${title} · ${SITE_NAME}`

    document.title = fullTitle
    document.documentElement.lang = 'tr'

    upsertMeta('name', 'description', description)
    upsertMeta('name', 'theme-color', '#FFE14A')
    upsertMeta('name', 'application-name', SITE_NAME)
    upsertMeta('name', 'apple-mobile-web-app-title', SITE_NAME)
    upsertMeta('name', 'robots', noIndex ? 'noindex,nofollow' : 'index,follow')

    upsertMeta('property', 'og:type', path === '/' ? 'website' : 'article')
    upsertMeta('property', 'og:site_name', SITE_NAME)
    upsertMeta('property', 'og:locale', 'tr_TR')
    upsertMeta('property', 'og:title', fullTitle)
    upsertMeta('property', 'og:description', description)
    upsertMeta('property', 'og:url', url)
    upsertMeta('property', 'og:image', imageUrl)
    upsertMeta('property', 'og:image:alt', `${SITE_NAME} paylaşım görseli`)

    upsertMeta('name', 'twitter:card', 'summary_large_image')
    upsertMeta('name', 'twitter:title', fullTitle)
    upsertMeta('name', 'twitter:description', description)
    upsertMeta('name', 'twitter:image', imageUrl)

    upsertLink('canonical', url)
  }, [title, description, path, image, noIndex])

  return null
}
