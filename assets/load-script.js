const pending=new Map();

export function loadScript(url,globalName){
 if(window[globalName])return Promise.resolve(window[globalName]);
 if(pending.has(url))return pending.get(url);
 const promise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const fail=()=>{clearTimeout(timer);script.remove();reject(new Error(`Chargement impossible : ${globalName}. Vérifiez la connexion et réessayez.`))};
  const timer=setTimeout(fail,30000);
  script.src=url;script.async=true;script.onerror=fail;
  script.onload=()=>{clearTimeout(timer);if(window[globalName])resolve(window[globalName]);else fail()};
  document.head.append(script);
 });
 pending.set(url,promise);
 promise.catch(()=>pending.delete(url));
 return promise;
}
