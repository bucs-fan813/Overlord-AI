import "sonner/dist/styles.css"
import {createRoot} from "react-dom/client"
import {useEffect,useState} from "react"
import {RouterProvider} from "@tanstack/react-router"
import {getRouter} from "./router"
import {connect} from "./services/http/http-adapter"
import "./styles.css"
import legacyHtml from "../legacy/index.html?raw"
import legacyStyle from "../legacy/style.css?raw"
import {ApertureMark} from "./components/shell/Wordmark"

const session = document.querySelector<HTMLMetaElement>('meta[name="studio-session"]')
const localKey = session?.content
session?.remove()

function SignIn(){
 const [error,setError]=useState(""),[busy,setBusy]=useState(false)
 const [router,setRouter]=useState<ReturnType<typeof getRouter>>()
 useEffect(()=>{
   if(localKey) connect(localKey,true).then(()=>setRouter(getRouter())).catch(()=>setError("Local session expired. Reload this page."))
 },[])
 if(router)return <RouterProvider router={router}/>
 if(localKey)return <main role="status" className="grid min-h-dvh place-items-center">{error || "Opening Studio…"}</main>
 return <main className="grid min-h-dvh place-items-center p-6">
 <form className="w-full max-w-sm rounded-2xl border bg-surface p-8 space-y-5" onSubmit={async e=>{
 e.preventDefault();const input=e.currentTarget.elements.namedItem("secret") as HTMLInputElement
 setBusy(true);try{await connect(input.value.trim());input.value="";setRouter(getRouter())}
 catch(e){setError(e instanceof Error?e.message:'Connection failed')}finally{setBusy(false)}
 }}>
 <ApertureMark className="size-11 rounded-xl"/><h1 className="text-2xl font-display">Overwatch Studio</h1>
 <label className="block text-sm">Administrator access key<input name="secret" className="mt-2 w-full rounded-md border bg-background p-3" type="password" autoComplete="current-password" required/></label>
 <button disabled={busy} className="w-full rounded-md bg-primary text-primary-foreground p-3">{busy?'Connecting…':'Unlock Studio'}</button>
 <p role="alert" className="text-sm text-destructive">{error}</p></form></main>
}
if(['#control','#control/models','#control/engines'].includes(location.hash)){
 document.querySelector('link[rel=stylesheet]')?.remove()
 const sheet=new CSSStyleSheet();sheet.replaceSync(legacyStyle);document.adoptedStyleSheets=[sheet]
 document.body.innerHTML=legacyHtml.split('<body>')[1]!.split('</body>')[0]!
 import('../legacy/ui.js').then(m=>m.control(localKey))
}else createRoot(document.getElementById('root')!).render(<SignIn/>)
