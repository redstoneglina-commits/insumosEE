export class HttpError extends Error { constructor(status,message){super(message);this.status=status;} }
export function fail(status,message){throw new HttpError(status,message);}
export function text(value,label,max=160){if(typeof value!=='string')fail(400,`${label} inválido.`);const v=value.trim();if(!v||v.length>max)fail(400,`${label} deve ter entre 1 e ${max} caracteres.`);return v;}
export function enumValue(value,values,label){if(!values.includes(value))fail(400,`${label} inválido.`);return value;}
export function json(data,status=200,headers={}){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});}
