# Источники и лицензии

## Биологические данные

- **FishBase** — видовые карточки для проверки размеров, способа измерения и диапазонов глубин. Ссылки хранятся в поле `sources` каталога. [FishBase](https://www.fishbase.se/)
- **GBIF** — таксономическое сопоставление всех 30 видов и выборка зарегистрированных наблюдений. Для карты сохраняются ID записи, координаты, лицензия и ID набора. Использованы записи `HUMAN_OBSERVATION` с координатами, без отметки GBIF о геопространственной ошибке, с лицензиями CC0 или CC BY 4.0. Оставлено до одной записи на ячейку 2° × 2° и до 28 точек на вид. Каждая точка ведёт на исходную запись, наборы и их лицензии указаны под картой. [Документация GBIF](https://techdocs.gbif.org/en/openapi/)
- **WoRMS** и **Eschmeyer’s Catalog of Fishes** подтвердили актуальное написание *Ostracion cubicum* для №007. Написание *Ostracion cubicus* из ТЗ сохранено как поисковый синоним. Состав каталога из 30 видов сохранён. [WoRMS](https://www.marinespecies.org/aphia.php?id=403462&p=taxdetails) · [Eschmeyer’s Catalog of Fishes](https://researcharchive.calacademy.org/research/ichthyology/catalog/fishcatget.asp?spid=23455)
- **OBIS** подходит для расширения морской части. В MVP для морских и пресноводных видов выбран единый источник наблюдений GBIF. **Fish-Vista** описывает признаки и сегментацию на музейных изображениях. Для небольшого стартового каталога признаки и цвета размечены вручную по видимым частям рыбы. [Руководство OBIS](https://manual.obis.org/access.html) · [Fish-Vista](https://openaccess.thecvf.com/content/CVPR2025/html/Mehrab_Fish-Vista_A_Multi-Purpose_Dataset_for_Understanding__Identification_of_Traits_CVPR_2025_paper.html)

## Изображения и оформление

- [`data/image-credits.json`](data/image-credits.json) — реестр авторов, источников, лицензий, типов изображений и локальных WebP-файлов. То же авторство, ссылка на оригинал, лицензия и сведения о преобразовании доступны в каждом досье. В выборе файлов использованы Public Domain, CC BY и CC BY-SA. Для материалов iNaturalist, размещённых на Commons, проверялась лицензия конкретного файла. [Правила лицензирования iNaturalist](https://help.inaturalist.org/en/support/solutions/articles/151000169918)
- Для Barreleye и Kuhli Loach выбраны подписанные научные иллюстрации. Галерея Humpback Anglerfish содержит фото образца NOAA и научную иллюстрацию. [Barreleye](https://commons.wikimedia.org/wiki/File:Macropinna_microstoma_illustration.png) · [Kuhli Loach](https://commons.wikimedia.org/wiki/File:Pangio_kuhlii_Bleeker.jpg) · [Фото NOAA](https://commons.wikimedia.org/wiki/File:Melanocetus_johnsonii_by_NOAA.jpg)
- Геометрия суши Natural Earth 1:110m опубликована в общественном достоянии. [`data/world-land.geojson`](data/world-land.geojson) · [Условия использования Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)
- Шрифты DM Sans и Instrument Serif поставляются с лицензиями SIL Open Font License. [DM Sans](assets/OFL-DM-Sans.txt) · [Instrument Serif](assets/OFL-Instrument-Serif.txt)

- В файлах Instrument Serif (Regular, Italic, 400) и DM Sans (переменное начертание 400–700) кириллица отсутствует. Для русских заголовков используются кириллические подмножества Old Standard TT (Regular, Italic, 400), для основного текста — Golos Text (400–700). Латинские символы и логотип по-прежнему набираются исходными гарнитурами. Все четыре семейства распространяются по SIL Open Font License 1.1. [Old Standard TT](assets/OFL-Old-Standard-TT.txt) · [Golos Text](assets/OFL-Golos-Text.txt)

## Партия 031–101

- Для 70 новых видов использованы таксономия GBIF, связанные видовые описания на русском и английском языках и сводки FishBase. Размеры и глубины по доступным карточкам сверены через немецкое зеркало FishBase. При различии источников указана конкретная метрика или оставлено пустое поле необязательной глубины. [Зеркало FishBase](https://www.fishbase.de/)
- Для зебровой акулы принято написание *Stegostoma tigrinum* по WoRMS. Сопоставление GBIF выполнено с таксоном *Stegostoma fasciatum*. [WoRMS](https://www.marinespecies.org/aphia.php?p=taxdetails&id=313100) · [GBIF](https://www.gbif.org/species/2417450)
- Основные изображения проверены по страницам Commons и визуально. В ряде глубоководных карточек используются фотографии научных или музейных образцов. У №054, №057, №072 и №100 основной материал — научная иллюстрация, указанная как таковая. Источник, автор и условия использования доступны у каждого изображения. №077 остаётся в очереди до подтверждения вида на фото.
