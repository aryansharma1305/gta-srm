// Corrections for OSM buildings, keyed by OSM id. Colours and floors come from photos unless noted.
export const BUILDINGS = {
  64399872: { height: 26, color: '#e6b5b0', facade: { rows: 3, spacing: 4.5, arched: true, glass: '#2f6f9f' } }, // SRM Hotel
  64399865: { height: 17, color: '#e0a5a3', facade: { rows: 4, spacing: 5, arched: false, glass: '#4a5a66' } }, // SRM MBA Block
  // Hand-built models from photos. They replace the plain block.
  188582618: { height: 54, model: 'techPark' },
  676318049: { height: 58, model: 'techPark2' },
  1447067897: { height: 22, model: 'vendharSquare' },
}

// 17 floors and a terrace, from the user. Colours from photos.
const ESTANCIA = { height: 59.5, color: '#f4f2ee', bands: ['#cf6b2e', '#8f959b'], terrace: true }
// 4 floors, from the user.
const ABODE = { height: 14, color: '#ece9e1', bands: ['#c48d2c', '#8f9399'] }
// 8 floors is read off a photo of the boys' hostels; the other hostels are assumed to match.
const hostel = sign => ({ height: 28, color: '#f0ebde', bands: ['#cfa24e', '#fbfaf5'], sign })
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
for (const id of range(628760978, 628760982)) BUILDINGS[id] = ESTANCIA
for (const id of [...range(722479421, 722479427), ...range(722479430, 722479442), 634223403, 634223405]) BUILDINGS[id] = ABODE
Object.entries({
  1216059333: 'PAARI', 241765449: 'KAARI', 1443234346: 'OORI', 1443234347: 'ADHYAMAN', 1443234348: 'NELSON MANDELA',
  1443234349: 'AGASTHAYAR', 718914044: 'MANORANJITHAM', 1428764543: 'N BLOCK', 1428764544: 'M BLOCK',
  1428764545: 'KALPANA CHAWLA', 1428764542: 'D BLOCK', 64399874: 'MEENAKSHI',
}).forEach(([id, sign]) => { BUILDINGS[id] = hostel(sign) })

// Tea stalls where people hang around. Each is moved to the closest free roadside.
export const TEA_SPOTS = [
  [12.8213, 80.0381], [12.8252, 80.0409], [12.81993, 80.04147], [12.8181, 80.0372],
  [12.8296, 80.0452], [12.8322, 80.0477], [12.8429, 80.0588], [12.8446, 80.0607],
]

// view = camera offset in metres from the place: [east, up, south]. labelHeight is only for places OSM does not label.
export const PLACES = [
  { name: 'Arch Gate', lat: 12.82305, lon: 80.04122, labelHeight: 27, view: [-62, 14, 8] },
  { name: 'Tech Park', lat: 12.8247, lon: 80.045582, view: [-10, 38, 175] },
  { name: 'Java Green', lat: 12.82335, lon: 80.04448, view: [0, 6, 47] },
  { name: 'Clock Tower', lat: 12.822944, lon: 80.044822, view: [0, 5, 40] },
  { name: 'Chola statue', lat: 12.822966, lon: 80.04277, labelHeight: 10, view: [0, 4, 17] },
  { name: 'Vendhar Square', lat: 12.823755, lon: 80.045633, view: [-105, 26, -28] },
  { name: 'Coffee House', lat: 12.8307389, lon: 80.0461094, labelHeight: 16, view: [-12, 7, -19] },
  { name: 'Paari Hostel', lat: 12.8225, lon: 80.04356, view: [-60, 30, -60] },
  { name: 'Abode Valley', lat: 12.8166, lon: 80.04, labelHeight: 35, view: [-180, 150, 230] },
  { name: 'Estancia Apartments', lat: 12.82682, lon: 80.0501, labelHeight: 78, view: [-230, 170, 300] },
  { name: 'Guduvanchery Signal', lat: 12.8439054, lon: 80.0597919, labelHeight: 14, view: [-38, 22, 48] },
]
