import type { Logs, PaySettings } from '../domain/workPay'
const key='shiftlog.worklogs.v1', settingsKey='shiftlog.paysettings.v1'
function read<T>(k:string,f:T):T {try {return JSON.parse(localStorage.getItem(k)||'null')??f}catch{return f}}
export const loadLogs=()=>read<Logs>(key,{})
export const loadPaySettings=()=>read<Record<string,PaySettings>>(settingsKey,{})
export const saveLogs=(data:Logs)=>localStorage.setItem(key,JSON.stringify(data))
export const savePaySettings=(data:Record<string,PaySettings>)=>localStorage.setItem(settingsKey,JSON.stringify(data))
