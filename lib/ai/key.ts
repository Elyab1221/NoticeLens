export const validKeyFormat = (key: string) => /^[a-zA-Z0-9._-]{15,1024}$/.test(key)
