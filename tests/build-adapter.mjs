// Pass this path to NEXT_ADAPTER_PATH for a local adapter build. Next.js
// renders the real app and writes its prerendered pages to the route cache.
// No files are sent to a platform.
export default {
  name: 'NoticeLens local output check',
  async onBuildComplete({ outputs }) {
    if (!outputs.prerenders.some((item) => item.pathname === '/'))
      throw Error('The build has no prerendered home page')
  },
}
