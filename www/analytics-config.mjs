const withoutQueryAndHash = (url) => url.replace(/[?#].*$/, '')

export const plausibleConfig = (domain) => {
  if (!domain?.trim()) return null
  return {
    domain: domain.trim(),
    // The tracker is served from teambalance.nl, so its default endpoint would be teambalance.nl too.
    endpoint: 'https://plausible.io/api/event',
    autoCapturePageviews: true,
    outboundLinks: false,
    fileDownloads: false,
    formSubmissions: false,
    logging: false,
    transformRequest: (payload) => {
      const scrubbed = { ...payload, u: withoutQueryAndHash(payload.u), r: payload.r ? withoutQueryAndHash(payload.r) : payload.r }
      delete scrubbed.p
      return scrubbed
    },
  }
}
