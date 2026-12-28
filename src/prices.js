// Car prices by garage number, shared with the landing page.
export const starters=[0,2,5]
export const prices={1:45000,3:90000,4:28000}
export const priceOf=car=>starters.includes(car)?0:prices[car]??180000
export const purse='jalan-jauh-garage-1'
