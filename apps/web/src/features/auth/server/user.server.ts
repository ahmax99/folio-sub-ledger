import { type FirmList, ID_TOKEN_HEADER } from '@shared/config'

import {
  serverApiClient,
  serverAuthApiClient
} from '@/lib/serverApiClient.server'

const context = { route: '/api/v1/organizations/' }

// Every firm the signed-in identity belongs to; empty before firm setup.
export const listFirms = async () =>
  serverAuthApiClient.get('organizations', { context }).json<FirmList>()

export const listFirmsWithIdToken = async (idToken: string) =>
  serverApiClient
    .get('organizations', { headers: { [ID_TOKEN_HEADER]: idToken }, context })
    .json<FirmList>()
