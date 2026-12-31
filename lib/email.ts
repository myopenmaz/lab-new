// Email boundary for transactional mail (Cloudflare Email Service).
//
// Sending requires ALL of the following external configuration, which is
// deliberately NOT committed to wrangler.jsonc by this change:
//   1. A Worker `send_email` binding named EMAIL, e.g.
//      "send_email": [{ "name": "EMAIL" }]
//   2. The sending domain onboarded to Email Sending
//      (wrangler email sending enable <domain>, with SPF/DKIM published).
//   3. Worker vars/secrets: EMAIL_FROM (address on the onboarded domain),
//      optionally EMAIL_FROM_NAME and EMAIL_REPLY_TO.
//
// Until every item is present, status is reported as 'unconfigured' and no
// send is attempted or claimed.

type EmailStatus={configured:boolean;reason:string};

async function workerEnv():Promise<any>{
  try{
    const mod:any=await import('cloudflare:workers');
    return mod?.env||{};
  }catch{
    return {};
  }
}

function envValue(env:any,key:string){
  const fromEnv=typeof env?.[key]==='string'?env[key].trim():'';
  if(fromEnv) return fromEnv;
  try{
    const proc=(globalThis as any).process?.env?.[key];
    return typeof proc==='string'?proc.trim():'';
  }catch{
    return '';
  }
}

export async function passwordResetEmailStatus():Promise<EmailStatus>{
  const env=await workerEnv();
  if(!env?.EMAIL||typeof env.EMAIL.send!=='function'){
    return {configured:false,reason:'email binding EMAIL is not configured'};
  }
  if(!envValue(env,'EMAIL_FROM')){
    return {configured:false,reason:'EMAIL_FROM is not configured'};
  }
  return {configured:true,reason:'configured'};
}

export async function sendPasswordResetEmail(input:{to:string;resetUrl:string}){
  const env=await workerEnv();
  const status=await passwordResetEmailStatus();
  if(!status.configured){
    return {sent:false,configured:false,reason:status.reason};
  }
  const from=envValue(env,'EMAIL_FROM');
  const fromName=envValue(env,'EMAIL_FROM_NAME')||'Code Blue Library';
  const replyTo=envValue(env,'EMAIL_REPLY_TO');
  const text=[
    'Password reset requested for your Code Blue Library student account.',
    '',
    'Open the link below within 30 minutes to choose a new password:',
    input.resetUrl,
    '',
    'If you did not request this, ignore this email; your password is unchanged.'
  ].join('\n');
  const html=`<p>Password reset requested for your Code Blue Library student account.</p><p>Open the link below within 30 minutes to choose a new password:</p><p><a href="${input.resetUrl}">Reset your password</a></p><p>If you did not request this, ignore this email; your password is unchanged.</p>`;
  try{
    await env.EMAIL.send({
      from:{email:from,name:fromName},
      to:input.to,
      subject:'Code Blue Library — reset your password',
      text,
      html,
      ...(replyTo?{replyTo}:{})
    });
    return {sent:true,configured:true,reason:'sent'};
  }catch{
    // Never log the recipient link or token; surface only a generic failure.
    return {sent:false,configured:true,reason:'send_failed'};
  }
}
