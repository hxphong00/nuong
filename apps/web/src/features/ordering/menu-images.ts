interface MenuImage {
  src: string;
  alt: string;
  sourceUrl: string;
  author: string;
  license: string;
  licenseUrl: string;
}

// Downloaded Commons photographs, resized and converted to WebP; see docs/nguon-anh.md.
export const menuImages: Record<string, MenuImage> = {
  "beef": {
    "src": "/images/menu-beef.webp",
    "alt": "Ảnh minh họa các lát thịt bò nướng kiểu Hàn Quốc",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Chadolbagi-gui.jpg",
    "author": "lazy fri13th",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0/"
  },
  "rib": {
    "src": "/images/menu-rib.webp",
    "alt": "Ảnh minh họa sườn bò tẩm ướp nướng kiểu Hàn Quốc",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Korean_barbecue-Galbi-06.jpg",
    "author": "Peterjhpark / Home Cooking Diary",
    "license": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  "pork": {
    "src": "/images/menu-pork.webp",
    "alt": "Ảnh minh họa thịt heo sốt cay kiểu Hàn Quốc",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Jeyuk-bokkeum_4.jpg",
    "author": "대경라이프",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  "rice": {
    "src": "/images/menu-rice.webp",
    "alt": "Ảnh minh họa cơm trộn thố đá với rau và trứng",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Dolsot-bibimbap.jpg",
    "author": "Sous Chef",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0/"
  },
  "kimchi": {
    "src": "/images/menu-kimchi.webp",
    "alt": "Ảnh minh họa canh kim chi trong thố",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Korean.food-kimchi.jjiggae-01.jpg",
    "author": "ayustety",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/"
  },
  "tea": {
    "src": "/images/menu-tea.webp",
    "alt": "Ảnh minh họa trà lúa mạch rang",
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:Boricha_(barley_tea).jpg",
    "author": "국립국어원",
    "license": "CC BY-SA 2.0 KR",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/kr/"
  }
};
