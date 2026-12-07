"use client";

import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { alert } from "./index";

export function FormDialog({title,children,onClose,wide=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean}){
  const [host,setHost]=useState<HTMLDivElement|null>(null);
  const dismiss=useEffectEvent(onClose);
  useEffect(()=>{
    const container=document.createElement("div");
    container.className="pos-sheet-content";
    let disposed=false;
    let timer:ReturnType<typeof setTimeout>;
    async function show(){
      if(disposed)return;
      // A confirmation, validation message or loading indicator can temporarily replace the form.
      if(alert.isOpen()){timer=setTimeout(show,100);return;}
      const result=await alert.form(title,container,wide,()=>setHost(container));
      if(disposed)return;
      if(result.dismiss){dismiss();return;}
      timer=setTimeout(show,100);
    }
    timer=setTimeout(show,0);
    return()=>{disposed=true;clearTimeout(timer);if(container.isConnected)alert.close();};
  },[title,wide]);
  return host?createPortal(children,host):null;
}
