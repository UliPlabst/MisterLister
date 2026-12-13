import { inject, Injectable } from "@angular/core";
import { BehaviorSubject, fromEvent, skip } from "rxjs";
import { IServiceWorkerOptions } from "src/global/db";
import { EventBus } from "../misc/EventBus";
import { DecryptedList } from "../types";
import { ICheckList } from "../types.api";
import { Disposable, DisposableCollection, LambdaDisposable } from "../utils";
import { decryptList } from "../utils/utils.list";
import { DialogService } from "./dialog.service";
import { InfoService } from "./info.service";
import { StorageService } from "./storage.service";

type SwEventMap = {
  listUpdate: {
    list: DecryptedList;
  },
  /** Somebody else changed the list (push notification arrived) */
  listPushed: {
    listKey: string;
  }
}

@Injectable({
  providedIn: "root"
})
export class SwService extends Disposable
{
  enabled = false;
  private _swOptions$ = new BehaviorSubject<IServiceWorkerOptions>(null);
  swOptions$ = this._swOptions$.asObservable().pipe(skip(1));
  private _disp = new DisposableCollection();
  
  bus = new EventBus<SwEventMap>();
  private _ready$ = new BehaviorSubject<boolean>(false);
  public ready$ = this._ready$.asObservable();
  private info = inject(InfoService);
  private dialog = inject(DialogService);
  private _updatePromptOpen = false;
  
  constructor(
    public storage: StorageService
  )
  {
    super();
    this.init();
  }
  
  dispose()
  {
    this._disp.dispose();
  }
  
  async init()
  {
    if ("serviceWorker" in navigator) 
    {
      let reg = await navigator.serviceWorker.register("service-worker.js");
      this._ready$.next(true);
      console.log("Custom SW registered");
      this.watchForUpdates(reg);
    }
    else
    {
      console.warn("Service worker not supported in this browser");
      this.info.showMessage("warning", "Service worker not supported in this browser. Offline functionality will be disabled.");
      this._ready$.next(false);
    }
    this._ready$.complete();
    
    fromEvent(navigator.serviceWorker, "message")
      .subscribe(async (e: MessageEvent) => {
        if(e.data?.type == "LIST_PUSH" && e.data.listKey)
        {
          this.bus.emit("listPushed", { listKey: e.data.listKey });
          return;
        }
        if(e.data?.type == "LIST_SYNC")
        {
          let list = e.data.list as ICheckList;
          if(!list)
            return;
          let key = await this.storage.getKey(list.key);
          if(!key)
            return;
          let decrypted = await decryptList(list, key);
          this.bus.emit("listUpdate", { list: decrypted });
        }
      })
      .addTo(this._disp);
  }
  
  /**
   * The service worker activates itself as soon as a new version is installed. If the page
   * was already controlled by a worker, the page is running outdated code, so offer a reload.
   * Also checks for a new version regularly, as this single page app is rarely reloaded.
   */
  private watchForUpdates(reg: ServiceWorkerRegistration)
  {
    let hadController = navigator.serviceWorker.controller != null;
    fromEvent(navigator.serviceWorker, "controllerchange")
      .subscribe(() => {
        if(!hadController)
        {
          hadController = true; // first install taking control, nothing outdated
          return;
        }
        this.offerReload();
      })
      .addTo(this._disp);
    const check = () => reg.update().catch(() => {});
    const interval = setInterval(check, 60 * 60 * 1000);
    new LambdaDisposable(() => clearInterval(interval)).addTo(this._disp);
    fromEvent(document, "visibilitychange")
      .subscribe(() => {
        if(document.visibilityState == "visible")
          check();
      })
      .addTo(this._disp);
  }
  
  private async offerReload()
  {
    if(this._updatePromptOpen)
      return;
    this._updatePromptOpen = true;
    try
    {
      let res = await this.dialog.confirm(
        "New version available",
        [
          "A new version of MisterLister is available.",
          "Reload now to update. Your changes are saved on this device."
        ],
        "Reload",
        "Later"
      );
      if(res)
        location.reload();
    }
    finally
    {
      this._updatePromptOpen = false;
    }
  }
  
  async updateOptions(options: Partial<IServiceWorkerOptions>)
  {
    let opts = {
      ...this._swOptions$.value,
      ...options
    }
    await this.storage.db.setSwOptions(opts);
    if ("serviceWorker" in navigator) 
    {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg) {
          reg.active?.postMessage({ type: "UPDATE_SW_OPTS" });
        }
      });
    }
  }
  
  
  
}