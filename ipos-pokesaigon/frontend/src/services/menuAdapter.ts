import type { BackendMenu } from "./orderApi";
export interface MenuOption {id:string;name:string;price:number}
export interface DisplayMenu {
  baseBowlPriceVnd:number;
  bases:MenuOption[];proteins:MenuOption[];toppings:MenuOption[];sauces:MenuOption[];drinks:MenuOption[];
}
export function toDisplayMenu(input:BackendMenu):DisplayMenu {
  if (!Number.isSafeInteger(input.baseBowlPriceVnd) || input.baseBowlPriceVnd < 0) {
    throw new Error("Giá menu không hợp lệ");
  }
  function entries(value:Record<string,{name:string;price:number}>):MenuOption[] {
    if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Danh sách menu không hợp lệ");
    return Object.entries(value).map(([id,entry])=>{
      if(!/^[a-z0-9_]+$/.test(id) || !entry || typeof entry.name!=="string" || !entry.name.trim() ||
         !Number.isSafeInteger(entry.price) || entry.price<0) throw new Error("Mục menu không hợp lệ");
      return {id,name:entry.name,price:entry.price};
    });
  }
  const mapped={
    baseBowlPriceVnd:input.baseBowlPriceVnd,
    bases:entries(input.bases),proteins:entries(input.proteins),
    toppings:entries(input.toppings),sauces:entries(input.sauces),drinks:entries(input.drinks),
  };
  if(!mapped.bases.length||!mapped.proteins.length||!mapped.sauces.length||!mapped.drinks.length)
    throw new Error("Menu chưa sẵn sàng");
  return mapped;
}
export const EMPTY_MENU:DisplayMenu={
  baseBowlPriceVnd:0,bases:[],proteins:[],toppings:[],sauces:[],drinks:[],
};
