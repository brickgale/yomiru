import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback)
const KEY_LENGTH = 32
const PIN_PATTERN = /^\d{4,6}$/

export const isValidPin = (pin: unknown): pin is string =>
  typeof pin === 'string' && PIN_PATTERN.test(pin)

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16)
  const key = (await scrypt(pin, salt, KEY_LENGTH)) as Buffer
  return `scrypt:${salt.toString('base64')}:${key.toString('base64')}`
}

export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  const [algorithm, saltPart, keyPart] = storedHash.split(':')
  if (algorithm !== 'scrypt' || !saltPart || !keyPart) {
    return false
  }

  try {
    const salt = Buffer.from(saltPart, 'base64')
    const expected = Buffer.from(keyPart, 'base64')
    const actual = (await scrypt(pin, salt, KEY_LENGTH)) as Buffer
    if (actual.length !== expected.length) {
      return false
    }
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}
