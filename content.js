// Everything the planetarium "knows" that is not computed: places, deep-sky objects, meteor showers, tour stops.

// name, latitude, longitude, time zone
const CITIES = [
['Ciudad de Guatemala',14.63,-90.51,'America/Guatemala'],['Antigua Guatemala',14.56,-90.73,'America/Guatemala'],['Quetzaltenango',14.83,-91.52,'America/Guatemala'],['Cobán',15.47,-90.37,'America/Guatemala'],
['Flores, Petén',16.93,-89.89,'America/Guatemala'],['Puerto Barrios',15.73,-88.59,'America/Guatemala'],['San Salvador',13.69,-89.22,'America/El_Salvador'],['Tegucigalpa',14.07,-87.19,'America/Tegucigalpa'],
['Managua',12.11,-86.24,'America/Managua'],['San José, Costa Rica',9.93,-84.08,'America/Costa_Rica'],['Ciudad de Panamá',8.98,-79.52,'America/Panama'],
['Londres',51.51,-0.13,'Europe/London'],['Dublín',53.35,-6.26,'Europe/Dublin'],['Edimburgo',55.95,-3.19,'Europe/London'],['Lisboa',38.72,-9.14,'Europe/Lisbon'],
['Madrid',40.42,-3.70,'Europe/Madrid'],['Barcelona',41.39,2.17,'Europe/Madrid'],['París',48.86,2.35,'Europe/Paris'],['Bruselas',50.85,4.35,'Europe/Brussels'],
['Ámsterdam',52.37,4.90,'Europe/Amsterdam'],['Berlín',52.52,13.40,'Europe/Berlin'],['Múnich',48.14,11.58,'Europe/Berlin'],['Zúrich',47.37,8.54,'Europe/Zurich'],
['Viena',48.21,16.37,'Europe/Vienna'],['Roma',41.90,12.50,'Europe/Rome'],['Praga',50.08,14.44,'Europe/Prague'],['Varsovia',52.23,21.01,'Europe/Warsaw'],
['Budapest',47.50,19.04,'Europe/Budapest'],['Copenhague',55.68,12.57,'Europe/Copenhagen'],['Oslo',59.91,10.75,'Europe/Oslo'],['Tromsø',69.65,18.96,'Europe/Oslo'],
['Estocolmo',59.33,18.07,'Europe/Stockholm'],['Helsinki',60.17,24.94,'Europe/Helsinki'],['Atenas',37.98,23.73,'Europe/Athens'],['Bucharest',44.43,26.10,'Europe/Bucharest'],
['Kiev',50.45,30.52,'Europe/Kiev'],['Estambul',41.01,28.98,'Europe/Istanbul'],['Moscú',55.76,37.62,'Europe/Moscow'],['Reikiavik',64.15,-21.94,'Atlantic/Reykjavik'],
['Nueva York',40.71,-74.01,'America/New_York'],['Boston',42.36,-71.06,'America/New_York'],['Washington D. C.',38.91,-77.04,'America/New_York'],['Atlanta',33.75,-84.39,'America/New_York'],
['Miami',25.76,-80.19,'America/New_York'],['Detroit',42.33,-83.05,'America/Detroit'],['Toronto',43.65,-79.38,'America/Toronto'],['Montreal',45.50,-73.57,'America/Toronto'],
['Chicago',41.88,-87.63,'America/Chicago'],['Houston',29.76,-95.37,'America/Chicago'],['Dallas',32.78,-96.80,'America/Chicago'],['Minneapolis',44.98,-93.27,'America/Chicago'],
['Denver',39.74,-104.99,'America/Denver'],['Phoenix',33.45,-112.07,'America/Phoenix'],['Los Angeles',34.05,-118.24,'America/Los_Angeles'],['San Francisco',37.77,-122.42,'America/Los_Angeles'],
['Seattle',47.61,-122.33,'America/Los_Angeles'],['Vancouver',49.28,-123.12,'America/Vancouver'],['Anchorage',61.22,-149.90,'America/Anchorage'],['Honolulu',21.31,-157.86,'Pacific/Honolulu'],
['Ciudad de México',19.43,-99.13,'America/Mexico_City'],['Bogotá',4.71,-74.07,'America/Bogota'],['Lima',-12.05,-77.04,'America/Lima'],['Quito',-0.18,-78.47,'America/Guayaquil'],
['Santiago',-33.45,-70.67,'America/Santiago'],['Buenos Aires',-34.60,-58.38,'America/Argentina/Buenos_Aires'],['São Paulo',-23.55,-46.63,'America/Sao_Paulo'],['Rio de Janeiro',-22.91,-43.17,'America/Sao_Paulo'],
['El Cairo',30.04,31.24,'Africa/Cairo'],['Casablanca',33.57,-7.59,'Africa/Casablanca'],['Lagos',6.52,3.38,'Africa/Lagos'],['Accra',5.60,-0.19,'Africa/Accra'],
['Nairobi',-1.29,36.82,'Africa/Nairobi'],['Johannesburgo',-26.20,28.05,'Africa/Johannesburg'],['Ciudad del Cabo',-33.92,18.42,'Africa/Johannesburg'],['Tel Aviv',32.09,34.78,'Asia/Jerusalem'],
['Riad',24.71,46.68,'Asia/Riyadh'],['Dubái',25.20,55.27,'Asia/Dubai'],['Teherán',35.69,51.39,'Asia/Tehran'],['Karachi',24.86,67.00,'Asia/Karachi'],
['Delhi',28.61,77.21,'Asia/Kolkata'],['Bombay',19.08,72.88,'Asia/Kolkata'],['Bengaluru',12.97,77.59,'Asia/Kolkata'],['Colombo',6.93,79.86,'Asia/Colombo'],
['Daca',23.81,90.41,'Asia/Dhaka'],['Bangkok',13.76,100.50,'Asia/Bangkok'],['Hanói',21.03,105.85,'Asia/Bangkok'],['Singapur',1.35,103.82,'Asia/Singapore'],
['Kuala Lumpur',3.14,101.69,'Asia/Kuala_Lumpur'],['Yakarta',-6.21,106.85,'Asia/Jakarta'],['Manila',14.60,120.98,'Asia/Manila'],['Hong Kong',22.32,114.17,'Asia/Hong_Kong'],
['Pekín',39.90,116.41,'Asia/Shanghai'],['Shanghái',31.23,121.47,'Asia/Shanghai'],['Taipéi',25.03,121.57,'Asia/Taipei'],['Seúl',37.57,126.98,'Asia/Seoul'],
['Tokio',35.68,139.69,'Asia/Tokyo'],['Osaka',34.69,135.50,'Asia/Tokyo'],['Perth',-31.95,115.86,'Australia/Perth'],['Adelaide',-34.93,138.60,'Australia/Adelaide'],
['Brisbane',-27.47,153.03,'Australia/Brisbane'],['Sídney',-33.87,151.21,'Australia/Sydney'],['Melbourne',-37.81,144.96,'Australia/Melbourne'],['Hobart',-42.88,147.33,'Australia/Hobart'],
['Auckland',-36.85,174.76,'Pacific/Auckland'],['Christchurch',-43.53,172.64,'Pacific/Auckland']
].map(([name, lat, lon, tz]) => ({name, lat, lon, tz}));

// id, name, RA deg, Dec deg (J2000), magnitude, apparent size in degrees, glow colour, what it is
const DEEP = [
['M31','Galaxia de Andrómeda',10.68,41.27,3.4,3,'#cfe0f5','Una galaxia espiral a unos 2.5 millones de años luz'],
['M33','Galaxia del Triángulo',23.46,30.66,5.7,1,'#cfe0f5','Una galaxia espiral a unos 2.7 millones de años luz'],
['M45','Pléyades',56.87,24.12,1.6,1.8,'#bcd6ff','Un cúmulo abierto de estrellas a unos 440 años luz'],
['M42','Nebulosa de Orión',83.82,-5.39,4,1.1,'#ffb9c4','Una nube donde nacen estrellas, a unos 1,340 años luz'],
['M44','Cúmulo del Pesebre',130.1,19.67,3.7,1.5,'#dfe8ff','Un cúmulo abierto de estrellas a unos 600 años luz'],
['M13','Cúmulo de Hércules',250.42,36.46,5.8,.33,'#ffe6c4','Un cúmulo globular a unos 23,000 años luz'],
['M8','Nebulosa de la Laguna',270.92,-24.38,6,1.2,'#ffb9c4','Una nube donde nacen estrellas, a unos 4,000 años luz'],
['M22','Cúmulo de Sagitario',279.1,-23.9,5.1,.5,'#ffe6c4','Un cúmulo globular a unos 10,000 años luz'],
['M7','Cúmulo de Ptolomeo',268.47,-34.79,3.3,1.3,'#dfe8ff','Un cúmulo abierto de estrellas a unos 980 años luz'],
['M41','Cúmulo M41',101.5,-20.76,4.5,.63,'#dfe8ff','Un cúmulo abierto de estrellas a unos 2,300 años luz'],
['M35','Cúmulo M35',92.25,24.34,5.3,.47,'#dfe8ff','Un cúmulo abierto de estrellas a unos 2,800 años luz'],
['M81','Galaxia de Bode',148.89,69.07,6.9,.4,'#cfe0f5','Una galaxia espiral a unos 12 millones de años luz'],
['M51','Galaxia del Remolino',202.47,47.2,8.4,.18,'#cfe0f5','Una galaxia espiral a unos 28 millones de años luz'],
['M57','Nebulosa del Anillo',283.4,33.03,8.8,.04,'#a9efe4','Las capas que expulsó una estrella moribunda, a unos 2,500 años luz'],
['M27','Nebulosa Dumbbell',299.9,22.72,7.4,.13,'#a9efe4','Las capas que expulsó una estrella moribunda, a unos 1,300 años luz'],
['NGC 869','Cúmulo Doble',35.2,57.14,3.7,1,'#dfe8ff','Dos cúmulos abiertos de estrellas, uno junto al otro, a unos 7,500 años luz'],
['Mel 111','Cúmulo de la Cabellera',186.6,26,1.8,5,'#dfe8ff','Un cúmulo abierto de estrellas a unos 280 años luz'],
['NGC 5139','Omega Centauri',201.7,-47.48,3.9,.6,'#ffe6c4','El cúmulo globular más grande de la Vía Láctea, a unos 17,000 años luz'],
['NGC 104','47 Tucanae',6.02,-72.08,4.1,.7,'#ffe6c4','Un cúmulo globular a unos 15,000 años luz'],
['NGC 3372','Nebulosa de Carina',161.27,-59.87,1,2,'#ffb9c4','Una nube donde nacen estrellas, a unos 8,000 años luz'],
['IC 2602','Pléyades del Sur',160.74,-64.4,1.9,1.4,'#bcd6ff','Un cúmulo abierto de estrellas a unos 490 años luz'],
['LMC','Gran Nube de Magallanes',80.9,-69.76,.9,9,'#cfe0f5','Una galaxia pequeña a unos 160,000 años luz'],
['SMC','Pequeña Nube de Magallanes',13.2,-72.8,2.7,4.5,'#cfe0f5','Una galaxia pequeña a unos 200,000 años luz']
].map(([id, name, ra, dec, mag, size, tint, about]) => ({kind:'deep', id, name, ra, dec, mag, size, tint, about}));

// name, peak month, peak day, days shown either side, radiant RA, Dec, peak hourly rate (ideal sky), parent body
const SHOWERS = [
['Cuadrántidas',1,3,2,230,49,110,'el asteroide 2003 EH1'],['Líridas',4,22,2,271,34,18,'el cometa Thatcher'],
['Eta Acuáridas',5,6,4,338,-1,50,'el cometa Halley'],['Delta Acuáridas del Sur',7,30,5,340,-16,25,'probablemente el cometa Machholz'],
['Perseidas',8,12,4,48,58,100,'el cometa Swift–Tuttle'],['Oriónidas',10,21,4,95,16,20,'el cometa Halley'],
['Leónidas',11,17,2,152,22,15,'el cometa Tempel–Tuttle'],['Gemínidas',12,14,3,112,33,150,'el asteroide Faetón'],['Úrsidas',12,22,2,217,76,10,'el cometa Tuttle']
].map(([name, month, day, span, ra, dec, rate, parent]) => ({name, month, day, span, ra, dec, rate, parent}));

// Fixed-star tour stops. The planner in app.js picks the ones that ride high tonight.
// aim: star HIP number, deep-sky id or [ra,dec] | figures: constellations to light up | hop: path to trace | weight: preference | near: keep beside this stop
const HIP = {Sirius:32349,Betelgeuse:27989,Rigel:24436,Alnilam:26311,Alnitak:26727,Mintaka:25930,Aldebaran:21421,Procyon:37279,Pollux:37826,Castor:36850,Capella:24608,
  Polaris:11767,Dubhe:54061,Merak:53910,Alkaid:67301,Arcturus:69673,Spica:65474,Regulus:49669,Vega:91262,Altair:97649,Deneb:102098,Antares:80763,Mirach:5447,MuAnd:4436,
  Alpheratz:677,Fomalhaut:113368,Canopus:30438,Acrux:60718,Gacrux:61084,Rigil:71683,Hadar:68702,Algol:14576,Mirfak:15863,Gamma:4427,Ruchbah:6686,Kaus:90185,Scheat:113881,Markab:113963,Algenib:1067};
const STOPS = [
{id:'orion',name:'Orión',aim:HIP.Alnilam,figures:['Ori'],fov:42,weight:10,
 text:()=>'Busca tres estrellas en una fila corta y recta: es el Cinturón, que mucha gente conoce como las Tres Marías. La anaranjada Betelgeuse marca un hombro; es una supergigante roja tan hinchada que, puesta en el lugar del Sol, se tragaría a Marte. En la esquina opuesta, Rigel brilla blanca azulada y es mucho más caliente.'},
{id:'m42',name:'Nebulosa de Orión',aim:'M42',figures:['Ori'],fov:9,weight:7,near:'orion',scope:true,
 text:()=>'Junto al Cinturón cuelga una manchita que con binoculares se vuelve una nube brillante. Ahí están naciendo estrellas ahora mismo, a unos 1,340 años luz. Es uno de los criaderos de estrellas más fáciles de ver en todo el cielo.'},
{id:'sirius',name:'Sirio',aim:HIP.Sirius,figures:['CMa'],hop:[HIP.Mintaka,HIP.Alnitak,HIP.Sirius],fov:55,weight:8,near:'orion',
 text:()=>'Sigue la línea del Cinturón de Orión hasta topar con la estrella más brillante de la noche. Sirio no es especialmente potente, solo está cerca: a 8.6 años luz. Cuando está baja, el aire descompone su luz y parpadea en colores.'},
{id:'taurus',name:'Tauro y las Pléyades',short:'Pléyades',aim:'M45',figures:['Tau'],hop:[HIP.Alnitak,HIP.Mintaka,HIP.Aldebaran,'M45'],fov:46,weight:8,near:'orion',scope:true,
 text:()=>'Sigue el Cinturón de Orión hacia el otro lado hasta la anaranjada Aldebarán, el ojo del Toro, y continúa hasta un grupito borroso. Son las Pléyades, también llamadas las Siete Cabritas. Casi todos cuentan seis estrellas; el cúmulo tiene más de mil, nacidas juntas.'},
{id:'gemini',name:'Cástor y Pólux',aim:HIP.Pollux,figures:['Gem'],fov:40,weight:5,
 text:()=>'Dos estrellas brillantes, una al lado de la otra, son las cabezas de los Gemelos. Pólux, un poco más brillante y de tono más cálido, es una gigante naranja a 34 años luz. Cástor parece una sola, pero son seis estrellas unidas por la gravedad.'},
{id:'capella',name:'Capella',aim:HIP.Capella,figures:['Aur'],fov:44,weight:4,
 text:()=>'Este punto dorado es la estrella más brillante de Auriga, el Cochero. En realidad son dos soles gigantes y amarillos, a 43 años luz, que giran uno alrededor del otro cada 104 días. Están más cerca entre sí que la Tierra del Sol.'},
{id:'cassiopeia',name:'Casiopea',aim:HIP.Gamma,figures:['Cas'],fov:38,weight:5,
 text:()=>'Cinco estrellas forman una W torcida, o una M, según la hora. Casiopea queda al otro lado del polo respecto a la Osa Mayor: cuando una está baja, la otra está alta. En un cielo oscuro se ve la Vía Láctea atravesándola.'},
{id:'andromeda',name:'Galaxia de Andrómeda',aim:'M31',figures:['And'],hop:[HIP.Alpheratz,HIP.Mirach,HIP.MuAnd,'M31'],fov:36,weight:9,scope:true,
 text:()=>'Salta de la esquina del Gran Cuadrado a Mirach, gira y sube dos estrellas. El óvalo tenue que está ahí es una galaxia entera. Su luz salió hace unos 2.5 millones de años: es lo más lejano que la mayoría de la gente llega a ver a simple vista.'},
{id:'polaris',name:'La Osa Mayor y la Estrella Polar',short:'Estrella Polar',aim:HIP.Polaris,figures:['UMa','UMi'],hop:[HIP.Merak,HIP.Dubhe,HIP.Polaris],fov:78,weight:7,north:true,
 text:c=>`Las dos estrellas del borde del Cucharón apuntan a la Estrella Polar. No es muy brillante, pero todo el cielo gira a su alrededor, así que siempre marca el norte. Su altura te dice tu latitud: aquí, unos ${Math.round(c.place.lat)}°.`},
{id:'algol',name:'Algol, la Estrella del Demonio',short:'Algol',aim:HIP.Algol,figures:['Per'],fov:36,weight:3,
 text:()=>'En Perseo hay una estrella que guiña el ojo. Cada 2.87 días, una compañera más tenue pasa frente a Algol y le quita unos dos tercios de su luz durante unas horas. Compárala hoy con sus vecinas y vuelve a verla mañana.'},
{id:'pegasus',name:'El Gran Cuadrado de Pegaso',short:'Gran Cuadrado',aim:[354,21.5],figures:['Peg'],fov:52,weight:4,
 text:()=>'Cuatro estrellas marcan un cuadrado grande y casi vacío. Contar las estrellas tenues que ves adentro es una buena prueba para tu cielo. Junto a su borde está 51 Pegasi, donde en 1995 se halló el primer planeta alrededor de una estrella parecida al Sol.'},
{id:'leo',name:'Régulo y Leo',short:'Leo',aim:HIP.Regulus,figures:['Leo'],fov:46,weight:6,
 text:()=>'Un signo de interrogación al revés forma la melena del León, y Régulo es el punto. Régulo, a 79 años luz, da una vuelta sobre sí misma en unas 16 horas; el Sol tarda casi un mes. Gira tan rápido que está achatada.'},
{id:'beehive',name:'Cúmulo del Pesebre',aim:'M44',figures:['Cnc'],fov:22,weight:3,scope:true,
 text:()=>'A medio camino entre los Gemelos y el León hay una mancha borrosa de unas tres Lunas de ancho. Con cualquier binocular se convierte en decenas de estrellas. Galileo le apuntó su telescopio y contó más de 40.'},
{id:'arcturus',name:'El arco hacia Arturo',short:'Arturo',aim:HIP.Arcturus,figures:['Boo','Vir'],hop:[HIP.Alkaid,HIP.Arcturus,HIP.Spica],fov:72,weight:7,
 text:()=>'Sigue la curva del mango del Cucharón hasta Arturo y continúa hasta Espiga. Arturo es una gigante naranja que envejece, a 37 años luz. El Sol se parecerá a ella dentro de varios miles de millones de años.'},
{id:'triangle',name:'Triángulo de Verano',aim:HIP.Vega,centre:[297,33],figures:['Lyr','Cyg','Aql'],hop:[HIP.Vega,HIP.Deneb,HIP.Altair,HIP.Vega],fov:64,weight:9,
 text:()=>'Vega, Deneb y Altair forman un triángulo enorme con tres constelaciones. Vega y Altair están cerca, a 25 y 17 años luz. Deneb parece más débil solo porque está a mucho más de mil años luz; es de las estrellas más luminosas que puedes ver.'},
{id:'m13',name:'Cúmulo de Hércules',aim:'M13',figures:['Her'],fov:30,weight:5,scope:true,
 text:()=>'A un lado del trapecio de Hércules hay una bola de varios cientos de miles de estrellas. Con binoculares es un punto borroso; un telescopio pequeño empieza a separarlas. En 1974 el radiotelescopio de Arecibo le envió un mensaje, que llegará en unos 23,000 años.'},
{id:'scorpius',name:'Antares y Escorpio',short:'Escorpio',aim:HIP.Antares,centre:[253,-33],figures:['Sco'],fov:44,weight:8,
 text:()=>'Es una de las pocas constelaciones que se parece a su nombre: pinzas, corazón y una larga cola en gancho. El corazón es Antares, una supergigante roja cientos de veces más ancha que el Sol. Su nombre significa «rival de Marte», por el color.'},
{id:'teapot',name:'La Tetera y el centro de la galaxia',short:'Centro galáctico',aim:[266.4,-29],figures:['Sgr'],fov:44,weight:8,
 text:()=>'Ocho estrellas de Sagitario dibujan claramente una tetera. El vapor que sale del pico es la parte más brillante de la Vía Láctea. Estás mirando hacia el centro de nuestra galaxia, a unos 27,000 años luz, detrás de nubes de polvo.'},
{id:'fomalhaut',name:'Fomalhaut',aim:HIP.Fomalhaut,figures:['PsA'],fov:44,weight:3,
 text:()=>'Una estrella brillante, sola en una zona apagada del cielo. Fomalhaut está a 25 años luz, es joven y la rodea un ancho anillo de restos helados, parecido a nuestro cinturón de Kuiper pero más grande.'},
{id:'crux',name:'La Cruz del Sur',aim:HIP.Acrux,centre:[196,-60],figures:['Cru','Cen'],hop:[HIP.Rigil,HIP.Hadar,HIP.Gacrux],fov:46,weight:10,
 text:()=>'Es la constelación más pequeña y la brújula del sur. Dos estrellas brillantes, Alfa y Beta Centauri, confirman que es la Cruz verdadera. Alarga su eje mayor cuatro veces y media para llegar al polo sur celeste; justo debajo está el sur.'},
{id:'carina',name:'Nebulosa de Carina',aim:'NGC 3372',figures:['Car'],fov:26,weight:6,scope:true,
 text:()=>'Un nudo brillante en la Vía Láctea del sur, más grande y luminoso que la Nebulosa de Orión. Adentro está Eta Carinae, una estrella masiva e inestable que en la década de 1840 llegó a ser la segunda más brillante de la noche y luego se apagó.'},
{id:'canopus',name:'Canopo',aim:HIP.Canopus,figures:['Car'],fov:50,weight:4,
 text:()=>'Es la segunda estrella más brillante de la noche, después de Sirio. Sirio gana por cercanía: Canopo está a unos 310 años luz y es más de diez mil veces más luminosa que el Sol. Las naves espaciales la han usado por décadas para orientarse.'},
{id:'clouds',name:'Las Nubes de Magallanes',short:'Nubes de Magallanes',aim:'LMC',centre:[50,-73],figures:[],fov:50,weight:8,
 text:()=>'Parecen pedazos sueltos de la Vía Láctea que nunca se van. Cada una es una galaxia pequeña, a unos 160,000 y 200,000 años luz. En 1987 explotó una estrella en la Gran Nube y se pudo ver a simple vista.'},
{id:'omega',name:'Omega Centauri',aim:'NGC 5139',figures:['Cen'],fov:26,weight:6,scope:true,
 text:()=>'Parece una estrella un poco borrosa. Son unos diez millones de estrellas apretadas en una bola a 17,000 años luz. Es tan grande, y sus estrellas de edades tan distintas, que quizá sea el corazón de una galaxia pequeña que la Vía Láctea se tragó.'}
];

// Nombres de estrellas de uso común en español; las demás conservan su nombre internacional.
const STAR_NAMES = {Sirius:'Sirio',Canopus:'Canopo',Arcturus:'Arturo',Procyon:'Proción',Aldebaran:'Aldebarán',Spica:'Espiga',Pollux:'Pólux',Castor:'Cástor',Regulus:'Régulo',Polaris:'Estrella Polar',Trapezium:'Trapecio'};
