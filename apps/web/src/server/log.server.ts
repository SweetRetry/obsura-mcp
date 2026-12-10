type Fields = Record<string, unknown>

export const log = (event: string, fields: Fields = {}) =>
  console.log(JSON.stringify({ event, ...fields }))

export const warn = (event: string, fields: Fields = {}) =>
  console.warn(JSON.stringify({ event, ...fields }))
