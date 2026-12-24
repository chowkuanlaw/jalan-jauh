import {stageAt,sections} from './route.js'

// Each station gives the driver a short approach to the subject. World
// distance is always metres, including when the HUD displays miles.
export const lookouts=[
  [2226,'Kampung tepi tasik','Follow the waterfront past the shophouses and coconut palms.'],
  [2984,'Island fortress','Look left across the water from the viaduct to the old fort.'],
  [4068,'Forest falls','The cascade drops into the creek on the right, beyond the timber rail.'],
  [8180,'Kampung Muara','Drive past the shophouses and the surau in the middle of town.'],
  [8708,'Old harbour','Look toward the boats and the vaulted boatyard on the left.'],
  [14068,'High viaduct','Drive out of the trees onto the long crossing above Lembah Bertam.'],
  [17168,'Gondola line','Watch the cabins cross above the misty pass.'],
  [18160,'Observatory','Look left at the moving telescope inside the zinc dome.'],
  [20813,'Sunset crossing','Take the elevated curve along Pantai Senja toward the coast.'],
  [23910,'Tanjung Senja','Roll into the final bend beside the lighthouse and its turning beacon.']
].map(([d,name,description])=>({d,name,description,section:sections[stageAt(d)].name}))
