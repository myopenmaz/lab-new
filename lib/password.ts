import crypto from 'node:crypto';

const KEYLEN = 64;

export function hashPassword(password:string){
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, KEYLEN).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password:string, stored:string){
  try{
    const [scheme,salt,hex] = String(stored || '').split('$');
    if(scheme !== 'scrypt' || !salt || !hex) return false;
    const expected = Buffer.from(hex,'hex');
    const actual = crypto.scryptSync(password,salt,expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected,actual);
  }catch{
    return false;
  }
}
