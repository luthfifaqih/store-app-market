"use client";

import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { ProductThumb } from "@/components/admin/product-thumb";
import { rupiah } from "@/lib/api";
import type { Product, Unit } from "@/lib/types";

export function ProductTile({product,threshold,add}:{product:Product;threshold:number;add:(product:Product,unit:Unit)=>void}){
  const [choice,choose]=useState<number>();
  const unit=product.units.find(u=>u.id===choice)??product.units.find(u=>Number(u.stock)>0)??product.units[0];
  if(!unit)return null;
  const stock=Number(unit.stock);
  return <article className="pos-product">
    <button className="pos-product-main" disabled={stock<=0} onClick={()=>add(product,unit)} aria-label={"Tambahkan "+product.name+" "+unit.name}>
      <span className="pos-product-photo"><ProductThumb name={product.name} url={product.image_url}/>{unit.tiers.length>0&&<span className="pos-wholesale">Grosir</span>}</span>
      <strong>{product.name}</strong>
      <span className="pos-price">{rupiah(unit.price)} <span>/ {unit.name}</span></span>
    </button>
    <div className="pos-unit-row">
      {product.units.length>1?<label className="pos-unit-select"><select aria-label={"Pilih satuan "+product.name} value={unit.id} onChange={e=>choose(Number(e.target.value))}>{product.units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select><ChevronDown size={14}/></label>:<span>{unit.name}</span>}
      <button className="pos-add" aria-label={"Tambah satu "+product.name} disabled={stock<=0} onClick={()=>add(product,unit)}><Plus size={18}/></button>
    </div>
    <small className="pos-stock" data-low={stock<=threshold}>{stock===0?"Habis":(stock<=threshold?"Stok menipis · ":"Stok ")+stock.toLocaleString("id-ID")+" "+unit.name}</small>
  </article>;
}
