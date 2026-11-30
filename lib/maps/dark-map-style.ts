/**
 * Estilo oscuro del mapa con los tokens de Transfer Black. Es el estilo JSON
 * clasico: no necesita un Map ID de Google Cloud.
 */
export const DARK_MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#16141c' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9ca1b5' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0a090c' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#2e2b38' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#211e29' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#0a090c' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#2e2b38' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a3646' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#dfbe6a' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a090c' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#2e2b38' }] },
];
