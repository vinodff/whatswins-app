const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
export const jwt = (claims) => `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ exp: 4102444800, ...claims })}.testsig`
