import { Injectable } from "@angular/core";
import { BehaviorSubject } from "rxjs";

type Settings = {
  /** Ticking an item immediately moves it to the deleted items. */
  autoMoveTickedToDeleted: boolean;
};

const storageKey = "settings";
const defaults: Settings = { autoMoveTickedToDeleted: false };

/** Device-local settings persisted in localStorage. */
@Injectable({
  providedIn: "root"
})
export class SettingsService
{
  private _settings$ = new BehaviorSubject<Settings>(this.load());
  settings$ = this._settings$.asObservable();
  
  get value()
  {
    return this._settings$.value;
  }
  
  set<K extends keyof Settings>(key: K, value: Settings[K])
  {
    const next = { ...this.value, [key]: value };
    this._settings$.next(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { }
  }
  
  private load(): Settings
  {
    try
    {
      return { ...defaults, ...JSON.parse(localStorage.getItem(storageKey) ?? "{}") };
    }
    catch
    {
      return { ...defaults };
    }
  }
}
