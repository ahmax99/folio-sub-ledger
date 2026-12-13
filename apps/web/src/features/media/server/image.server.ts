import {
  IMAGE_CACHE_CONTROL,
  isPublicImageKey,
  MediaModel
} from '@shared/config'

import { serverApiClient } from '@/lib/serverApiClient.server'

export const fetchImage = (imagePath: string) =>
  serverApiClient.get(`images/${imagePath}`, {
    context: { route: '/api/v1/images/*' }
  })

export const serveImage = async (searchParams: URLSearchParams) => {
  const query = MediaModel.imageQuery.safeParse(
    Object.fromEntries(searchParams)
  )
  if (!query.success) return new Response(null, { status: 400 })
  if (!isPublicImageKey(query.data.path))
    return new Response(null, { status: 404 })

  const upstream = await fetchImage(query.data.path)

  return new Response(upstream.body, {
    headers: {
      'Content-Type':
        upstream.headers.get('Content-Type') ?? 'application/octet-stream',
      'Cache-Control': IMAGE_CACHE_CONTROL,
      'X-Content-Type-Options': 'nosniff'
    }
  })
}
