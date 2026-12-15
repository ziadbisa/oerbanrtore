export interface DistrictOption {
  name: string;
  postalCodes: string[];
}

export interface CityOption {
  name: string;
  districts: DistrictOption[];
}

export interface ProvinceOption {
  name: string;
  cities: CityOption[];
}

export const INDONESIA_REGIONS: ProvinceOption[] = [
  {
    name: 'Aceh',
    cities: [
      {
        name: 'Kota Banda Aceh',
        districts: [
          { name: 'Baiturrahman', postalCodes: ['23241', '23242', '23243'] },
          { name: 'Kuta Alam', postalCodes: ['23121', '23122', '23126'] },
          { name: 'Syiah Kuala', postalCodes: ['23111', '23115'] },
        ],
      },
      {
        name: 'Kota Lhokseumawe',
        districts: [
          { name: 'Banda Sakti', postalCodes: ['24351', '24352'] },
          { name: 'Muara Dua', postalCodes: ['24352', '24353'] },
        ],
      },
    ],
  },
  {
    name: 'Sumatera Utara',
    cities: [
      {
        name: 'Kota Medan',
        districts: [
          { name: 'Medan Baru', postalCodes: ['20153', '20154', '20156'] },
          { name: 'Medan Petisah', postalCodes: ['20111', '20112', '20114'] },
          { name: 'Medan Johor', postalCodes: ['20142', '20143', '20146'] },
          { name: 'Medan Helvetia', postalCodes: ['20124', '20125'] },
        ],
      },
      {
        name: 'Kab. Deli Serdang',
        districts: [
          { name: 'Lubuk Pakam', postalCodes: ['20511', '20512'] },
          { name: 'Percut Sei Tuan', postalCodes: ['20371'] },
        ],
      },
    ],
  },
  {
    name: 'Sumatera Barat',
    cities: [
      {
        name: 'Kota Padang',
        districts: [
          { name: 'Padang Barat', postalCodes: ['25111', '25114', '25118'] },
          { name: 'Padang Timur', postalCodes: ['25121', '25126'] },
          { name: 'Koto Tangah', postalCodes: ['25171', '25176'] },
        ],
      },
      {
        name: 'Kota Bukittinggi',
        districts: [
          { name: 'Guguk Panjang', postalCodes: ['26111', '26115'] },
          { name: 'Mandiangin Koto Selayan', postalCodes: ['26121', '26129'] },
        ],
      },
    ],
  },
  {
    name: 'Riau',
    cities: [
      {
        name: 'Kota Pekanbaru',
        districts: [
          { name: 'Tampan / Tuah Madani', postalCodes: ['28291', '28293', '28294'] },
          { name: 'Marpoyan Damai', postalCodes: ['28125', '28282'] },
          { name: 'Sukajadi', postalCodes: ['28121', '28124'] },
        ],
      },
      {
        name: 'Kota Dumai',
        districts: [{ name: 'Dumai Kota', postalCodes: ['28811', '28812'] }],
      },
    ],
  },
  {
    name: 'Kepulauan Riau',
    cities: [
      {
        name: 'Kota Batam',
        districts: [
          { name: 'Batam Kota', postalCodes: ['29431', '29432', '29461'] },
          { name: 'Lubuk Baja', postalCodes: ['29432', '29444'] },
          { name: 'Sekupang', postalCodes: ['29422', '29428'] },
        ],
      },
      {
        name: 'Kota Tanjungpinang',
        districts: [{ name: 'Tanjungpinang Timur', postalCodes: ['29122', '29125'] }],
      },
    ],
  },
  {
    name: 'Jambi',
    cities: [
      {
        name: 'Kota Jambi',
        districts: [
          { name: 'Telanaipura', postalCodes: ['36122', '36124'] },
          { name: 'Kota Baru', postalCodes: ['36126', '36129'] },
        ],
      },
    ],
  },
  {
    name: 'Sumatera Selatan',
    cities: [
      {
        name: 'Kota Palembang',
        districts: [
          { name: 'Ilir Timur I', postalCodes: ['30121', '30126', '30129'] },
          { name: 'Ilir Barat I', postalCodes: ['30131', '30137', '30139'] },
          { name: 'Sukarami', postalCodes: ['30151', '30152'] },
        ],
      },
    ],
  },
  {
    name: 'Kepulauan Bangka Belitung',
    cities: [
      {
        name: 'Kota Pangkalpinang',
        districts: [
          { name: 'Bukit Intan', postalCodes: ['33147', '33149'] },
          { name: 'Taman Sari', postalCodes: ['33121', '33127'] },
        ],
      },
    ],
  },
  {
    name: 'Bengkulu',
    cities: [
      {
        name: 'Kota Bengkulu',
        districts: [
          { name: 'Ratu Agung', postalCodes: ['38223', '38224'] },
          { name: 'Gading Cempaka', postalCodes: ['38221', '38229'] },
        ],
      },
    ],
  },
  {
    name: 'Lampung',
    cities: [
      {
        name: 'Kota Bandar Lampung',
        districts: [
          { name: 'Tanjung Karang Pusat', postalCodes: ['35111', '35114'] },
          { name: 'Kedaton', postalCodes: ['35141', '35148'] },
          { name: 'Sukarame', postalCodes: ['35131', '35133'] },
        ],
      },
    ],
  },
  {
    name: 'DKI Jakarta',
    cities: [
      {
        name: 'Jakarta Selatan',
        districts: [
          { name: 'Kebayoran Baru', postalCodes: ['12110', '12120', '12160', '12190'] },
          { name: 'Setiabudi', postalCodes: ['12910', '12920', '12940', '12980'] },
          { name: 'Tebet', postalCodes: ['12810', '12820', '12840'] },
          { name: 'Cilandak', postalCodes: ['12410', '12430', '12450'] },
          { name: 'Kemang / Mampang Prapatan', postalCodes: ['12720', '12730', '12790'] },
        ],
      },
      {
        name: 'Jakarta Pusat',
        districts: [
          { name: 'Menteng', postalCodes: ['10310', '10320', '10350'] },
          { name: 'Tanah Abang', postalCodes: ['10210', '10230', '10270'] },
          { name: 'Gambir', postalCodes: ['10110', '10120', '10160'] },
        ],
      },
      {
        name: 'Jakarta Barat',
        districts: [
          { name: 'Grogol Petamburan', postalCodes: ['11440', '11450', '11470'] },
          { name: 'Kebon Jeruk', postalCodes: ['11510', '11530', '11550'] },
          { name: 'Kembangan', postalCodes: ['11610', '11620', '11650'] },
        ],
      },
      {
        name: 'Jakarta Timur',
        districts: [
          { name: 'Duren Sawit', postalCodes: ['13420', '13440', '13460'] },
          { name: 'Matraman', postalCodes: ['13110', '13120', '13150'] },
          { name: 'Cipayung', postalCodes: ['13810', '13840', '13890'] },
        ],
      },
      {
        name: 'Jakarta Utara',
        districts: [
          { name: 'Kelapa Gading', postalCodes: ['14240', '14250'] },
          { name: 'Penjaringan', postalCodes: ['14440', '14450', '14470'] },
        ],
      },
    ],
  },
  {
    name: 'Jawa Barat',
    cities: [
      {
        name: 'Kota Bandung',
        districts: [
          { name: 'Coblong', postalCodes: ['40131', '40132', '40135'] },
          { name: 'Bandung Wetan', postalCodes: ['40114', '40115', '40116'] },
          { name: 'Sumur Bandung', postalCodes: ['40111', '40112', '40113'] },
          { name: 'Buahbatu', postalCodes: ['40286', '40287'] },
        ],
      },
      {
        name: 'Kota Bekasi',
        districts: [
          { name: 'Bekasi Selatan', postalCodes: ['17141', '17144', '17148'] },
          { name: 'Bekasi Barat', postalCodes: ['17134', '17135', '17139'] },
          { name: 'Pondok Gede', postalCodes: ['17411', '17413'] },
        ],
      },
      {
        name: 'Kota Depok',
        districts: [
          { name: 'Beji', postalCodes: ['16421', '16424', '16426'] },
          { name: 'Pancoran Mas', postalCodes: ['16431', '16432', '16436'] },
          { name: 'Cinere', postalCodes: ['16512', '16514'] },
        ],
      },
      {
        name: 'Kota Bogor',
        districts: [
          { name: 'Bogor Tengah', postalCodes: ['16121', '16125', '16129'] },
          { name: 'Bogor Utara', postalCodes: ['16151', '16155'] },
        ],
      },
    ],
  },
  {
    name: 'Banten',
    cities: [
      {
        name: 'Kota Tangerang Selatan',
        districts: [
          { name: 'Serpong (BSD)', postalCodes: ['15310', '15311', '15318'] },
          { name: 'Pondok Aren (Bintaro)', postalCodes: ['15221', '15224', '15229'] },
          { name: 'Ciputat', postalCodes: ['15411', '15412', '15414'] },
        ],
      },
      {
        name: 'Kota Tangerang',
        districts: [
          { name: 'Karawaci', postalCodes: ['15112', '15115', '15116'] },
          { name: 'Ciledug', postalCodes: ['15151', '15153'] },
        ],
      },
      {
        name: 'Kota Serang',
        districts: [{ name: 'Serang', postalCodes: ['42111', '42116', '42118'] }],
      },
    ],
  },
  {
    name: 'Jawa Tengah',
    cities: [
      {
        name: 'Kota Semarang',
        districts: [
          { name: 'Semarang Tengah', postalCodes: ['50131', '50133', '50138'] },
          { name: 'Tembalang', postalCodes: ['50271', '50275', '50277'] },
          { name: 'Banyumanik', postalCodes: ['50261', '50265', '50269'] },
        ],
      },
      {
        name: 'Kota Surakarta (Solo)',
        districts: [
          { name: 'Laweyan', postalCodes: ['57141', '57145', '57148'] },
          { name: 'Banjarsari', postalCodes: ['57131', '57136', '57139'] },
        ],
      },
    ],
  },
  {
    name: 'DI Yogyakarta',
    cities: [
      {
        name: 'Kota Yogyakarta',
        districts: [
          { name: 'Gondokusuman', postalCodes: ['55221', '55222', '55224'] },
          { name: 'Umbulharjo', postalCodes: ['55161', '55165', '55167'] },
        ],
      },
      {
        name: 'Kab. Sleman',
        districts: [
          { name: 'Depok', postalCodes: ['55281', '55282', '55283'] },
          { name: 'Mlati', postalCodes: ['55284', '55285', '55288'] },
        ],
      },
      {
        name: 'Kab. Bantul',
        districts: [{ name: 'Kasihan', postalCodes: ['55181', '55183', '55184'] }],
      },
    ],
  },
  {
    name: 'Jawa Timur',
    cities: [
      {
        name: 'Kota Surabaya',
        districts: [
          { name: 'Gubeng', postalCodes: ['60281', '60282', '60286'] },
          { name: 'Tegalsari', postalCodes: ['60261', '60262', '60265'] },
          { name: 'Wonokromo', postalCodes: ['60241', '60243', '60245'] },
          { name: 'Sukolilo', postalCodes: ['60111', '60117', '60119'] },
        ],
      },
      {
        name: 'Kota Malang',
        districts: [
          { name: 'Klojen', postalCodes: ['65111', '65112', '65119'] },
          { name: 'Lowokwaru', postalCodes: ['65141', '65142', '65145'] },
        ],
      },
      {
        name: 'Kab. Sidoarjo',
        districts: [{ name: 'Waru', postalCodes: ['61256'] }],
      },
    ],
  },
  {
    name: 'Bali',
    cities: [
      {
        name: 'Kota Denpasar',
        districts: [
          { name: 'Denpasar Selatan', postalCodes: ['80221', '80226', '80228'] },
          { name: 'Denpasar Barat', postalCodes: ['80111', '80117', '80119'] },
        ],
      },
      {
        name: 'Kab. Badung',
        districts: [
          { name: 'Kuta', postalCodes: ['80361'] },
          { name: 'Kuta Utara (Canggu)', postalCodes: ['80361', '80363'] },
        ],
      },
    ],
  },
  {
    name: 'Nusa Tenggara Barat',
    cities: [
      {
        name: 'Kota Mataram',
        districts: [
          { name: 'Mataram', postalCodes: ['83121', '83126'] },
          { name: 'Cakranegara', postalCodes: ['83231', '83239'] },
        ],
      },
    ],
  },
  {
    name: 'Nusa Tenggara Timur',
    cities: [
      {
        name: 'Kota Kupang',
        districts: [
          { name: 'Oebobo', postalCodes: ['85111', '85112'] },
          { name: 'Kelapa Lima', postalCodes: ['85228', '85229'] },
        ],
      },
    ],
  },
  {
    name: 'Kalimantan Barat',
    cities: [
      {
        name: 'Kota Pontianak',
        districts: [
          { name: 'Pontianak Kota', postalCodes: ['78111', '78116'] },
          { name: 'Pontianak Selatan', postalCodes: ['78121', '78124'] },
        ],
      },
    ],
  },
  {
    name: 'Kalimantan Tengah',
    cities: [
      {
        name: 'Kota Palangka Raya',
        districts: [
          { name: 'Jekan Raya', postalCodes: ['73111', '73112'] },
          { name: 'Pahandut', postalCodes: ['73111', '73113'] },
        ],
      },
    ],
  },
  {
    name: 'Kalimantan Selatan',
    cities: [
      {
        name: 'Kota Banjarmasin',
        districts: [
          { name: 'Banjarmasin Tengah', postalCodes: ['70111', '70115'] },
          { name: 'Banjarmasin Timur', postalCodes: ['70232', '70236'] },
        ],
      },
      {
        name: 'Kota Banjarbaru',
        districts: [{ name: 'Banjarbaru Utara', postalCodes: ['70711', '70714'] }],
      },
    ],
  },
  {
    name: 'Kalimantan Timur',
    cities: [
      {
        name: 'Kota Balikpapan',
        districts: [
          { name: 'Balikpapan Selatan', postalCodes: ['76114', '76115'] },
          { name: 'Balikpapan Kota', postalCodes: ['76111', '76113'] },
        ],
      },
      {
        name: 'Kota Samarinda',
        districts: [
          { name: 'Samarinda Ulu', postalCodes: ['75123', '75124'] },
          { name: 'Samarinda Kota', postalCodes: ['75111', '75117'] },
        ],
      },
    ],
  },
  {
    name: 'Kalimantan Utara',
    cities: [
      {
        name: 'Kota Tarakan',
        districts: [{ name: 'Tarakan Tengah', postalCodes: ['77113', '77114'] }],
      },
    ],
  },
  {
    name: 'Sulawesi Utara',
    cities: [
      {
        name: 'Kota Manado',
        districts: [
          { name: 'Wenang', postalCodes: ['95111', '95113'] },
          { name: 'Sario', postalCodes: ['95114', '95115'] },
        ],
      },
    ],
  },
  {
    name: 'Gorontalo',
    cities: [
      {
        name: 'Kota Gorontalo',
        districts: [{ name: 'Kota Selatan', postalCodes: ['96111', '96115'] }],
      },
    ],
  },
  {
    name: 'Sulawesi Tengah',
    cities: [
      {
        name: 'Kota Palu',
        districts: [
          { name: 'Palu Timur', postalCodes: ['94111', '94118'] },
          { name: 'Palu Selatan', postalCodes: ['94113', '94114'] },
        ],
      },
    ],
  },
  {
    name: 'Sulawesi Barat',
    cities: [
      {
        name: 'Kab. Mamuju',
        districts: [{ name: 'Mamuju', postalCodes: ['91511', '91512'] }],
      },
    ],
  },
  {
    name: 'Sulawesi Selatan',
    cities: [
      {
        name: 'Kota Makassar',
        districts: [
          { name: 'Panakkukang', postalCodes: ['90231', '90232', '90235'] },
          { name: 'Rappocini', postalCodes: ['90221', '90222'] },
          { name: 'Tamalanrea', postalCodes: ['90241', '90245'] },
        ],
      },
    ],
  },
  {
    name: 'Sulawesi Tenggara',
    cities: [
      {
        name: 'Kota Kendari',
        districts: [
          { name: 'Mandonga', postalCodes: ['93111', '93113'] },
          { name: 'Kadia', postalCodes: ['93117', '93118'] },
        ],
      },
    ],
  },
  {
    name: 'Maluku',
    cities: [
      {
        name: 'Kota Ambon',
        districts: [
          { name: 'Sirimau', postalCodes: ['97121', '97127'] },
          { name: 'Nusaniwe', postalCodes: ['97114', '97117'] },
        ],
      },
    ],
  },
  {
    name: 'Maluku Utara',
    cities: [
      {
        name: 'Kota Ternate',
        districts: [{ name: 'Ternate Tengah', postalCodes: ['97711', '97714'] }],
      },
    ],
  },
  {
    name: 'Papua',
    cities: [
      {
        name: 'Kota Jayapura',
        districts: [
          { name: 'Jayapura Selatan', postalCodes: ['99221', '99222'] },
          { name: 'Abepura', postalCodes: ['99351', '99352'] },
        ],
      },
    ],
  },
  {
    name: 'Papua Barat',
    cities: [
      {
        name: 'Kab. Manokwari',
        districts: [{ name: 'Manokwari Barat', postalCodes: ['98311', '98312'] }],
      },
    ],
  },
  {
    name: 'Papua Selatan',
    cities: [
      {
        name: 'Kab. Merauke',
        districts: [{ name: 'Merauke', postalCodes: ['99611', '99616'] }],
      },
    ],
  },
  {
    name: 'Papua Tengah',
    cities: [
      {
        name: 'Kab. Mimika',
        districts: [{ name: 'Mimika Baru (Timika)', postalCodes: ['99911', '99952'] }],
      },
    ],
  },
  {
    name: 'Papua Pegunungan',
    cities: [
      {
        name: 'Kab. Jayawijaya',
        districts: [{ name: 'Wamena', postalCodes: ['99511'] }],
      },
    ],
  },
  {
    name: 'Papua Barat Daya',
    cities: [
      {
        name: 'Kota Sorong',
        districts: [
          { name: 'Sorong', postalCodes: ['98411', '98414'] },
          { name: 'Sorong Timur', postalCodes: ['98416', '98417'] },
        ],
      },
    ],
  },
];

export function getCitiesByProvince(provinceName: string): CityOption[] {
  const found = INDONESIA_REGIONS.find(
    (p) => p.name.toLowerCase() === provinceName.trim().toLowerCase()
  );
  return found ? found.cities : [];
}

export function getDistrictsByCity(provinceName: string, cityName: string): DistrictOption[] {
  const cities = getCitiesByProvince(provinceName);
  const found = cities.find((c) => c.name.toLowerCase() === cityName.trim().toLowerCase());
  return found ? found.districts : [];
}

export function getPostalCodesByDistrict(
  provinceName: string,
  cityName: string,
  districtName: string
): string[] {
  const districts = getDistrictsByCity(provinceName, cityName);
  const found = districts.find((d) => d.name.toLowerCase() === districtName.trim().toLowerCase());
  return found ? found.postalCodes : [];
}
