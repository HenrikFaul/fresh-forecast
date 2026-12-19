#!/usr/bin/env python3
"""
Fresh Forecast — 200+ termékes katalógus generátor (D sáv).

Kimenetek:
  game/catalog-data.js                          (window.FF_CATALOG + FF_CATEGORIES)
  game/assets/sprites/v14/catalog/<id>.png      (512x512 packshot, nem-hős termékek)
  game/assets/sprites/v14/catalog-contact-sheet.jpg

A 12 hős SKU képe NEM itt készül: assets/sprites/v14/products/<id>.png
(párhuzamos sáv, Meshy). A katalógus csak hivatkozik rájuk.

Packshot-módszer: részletes procedurális csomagolás-render PIL-lel,
2x supersampling (1024 -> 512), forma szerinti 3D-s árnyékolás,
gradiens, fénycsík, címke olvasható terméknévvel, kategória-színséma.
Parkside: sötétzöld/fekete szerszámforma részletekkel (tokmány, tárcsa,
fűrészlap, markolat, akku, szellőzők, márkajelzés).

Parkside források (nyilvánosan ellenőrizve, 2026-12-19):
  - lidl.de PABS 20-Li I9 terméklap; toolie.hu / pepita.hu / multikisgep.hu
    Parkside listák (PASSK 20-Li C4, PSBSA 20-Li C3, PDSSA 20-Li B2,
    PABSP 20-Li C4, PSBSAP 20-Li D4, PAS 4 D7, PBSA 12 E4, PSSA 20-Li B2)
  - rankito.hu: PHKSA 20-Li B3 körfűrész, PWSA 20-Li C3 sarokcsiszoló
  - ajanlatok.hu Lidl Parkside akciók (árak nagyságrendje)
  A Vercel parkside-catalog projekt a csatlakoztatott team-ben nem érhető
  el (404), ezért nem használtuk. Árak: tájékoztató/szimulált HUF.
"""
import hashlib, json, math, os, textwrap
from PIL import Image, ImageDraw, ImageFont, ImageFilter

GAME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_IMG = os.path.join(GAME, "assets/sprites/v14/catalog")
os.makedirs(OUT_IMG, exist_ok=True)

# id|név HU|név EN|ár HUF|egység|forma|szín
RAW = {
"fresh": ("Frissáru", "Fresh produce", "#00A651", 5, 120, -0.95, """
banana|Banán|Bananas|649|kg|produce|#F2C500
tomato|Fürtös paradicsom|Vine tomatoes|1199|kg|produce|#D92323
apple|Alma, Idared|Idared apples|699|kg|produce|#C1272D
pear|Körte, Vilmos|Williams pears|899|kg|produce|#A8B545
orange|Narancs|Oranges|799|kg|produce|#F07D12
lemon|Citrom|Lemons|999|kg|produce|#F5D90A
grape|Csemege szőlő|Table grapes|1299|kg|produce|#6B3FA0
strawberry|Eper 500 g|Strawberries 500 g|1499|doboz|tray|#E23B4E
blueberry|Áfonya 125 g|Blueberries 125 g|899|doboz|tray|#3B4A8C
peach|Őszibarack|Peaches|1099|kg|produce|#F59E6C
plum|Szilva|Plums|849|kg|produce|#5B2A86
melon|Sárgadinnye|Melon|599|kg|produce|#E8C766
cucumber|Kígyóuborka|Cucumber|449|db|produce|#2E7D32
pepper|Kaliforniai paprika|Bell peppers|1499|kg|produce|#E8A13A
carrot|Sárgarépa 1 kg|Carrots 1 kg|499|csomag|bag|#F07D12
potato|Burgonya 2,5 kg|Potatoes 2.5 kg|999|zsák|bag|#C9A227
onion|Vöröshagyma 1 kg|Onions 1 kg|549|csomag|bag|#B07D4F
garlic|Fokhagyma|Garlic|299|db|produce|#E8E0CC
lettuce|Fejes saláta|Butterhead lettuce|399|db|produce|#7CB342
cabbage|Fejes káposzta|White cabbage|449|kg|produce|#9CCC65
zucchini|Cukkini|Zucchini|899|kg|produce|#388E3C
eggplant|Padlizsán|Eggplant|999|kg|produce|#4A235A
mushroom|Csiperkegomba 500 g|Button mushrooms 500 g|999|doboz|tray|#D8C7A8
broccoli|Brokkoli|Broccoli|649|db|produce|#2E7D32
cauliflower|Karfiol|Cauliflower|799|db|produce|#F1EBD8
avocado|Avokádó|Avocado|599|db|produce|#33691E
"""),
"bakery": ("Pékség", "Bakery", "#F2A93B", 2, 110, -1.05, """
croissant|Vajas croissant|Butter croissant|449|db|loaf|#D98E32
bread|Kovászos kenyér 500 g|Sourdough loaf 500 g|699|db|loaf|#B06A28
baguette|Bagett|Baguette|399|db|loaf|#D9A44A
roll|Zsemle|Bread roll|129|db|loaf|#E0B36A
kifli|Kifli|Crescent roll|149|db|loaf|#D9A44A
pretzel|Perec|Pretzel|349|db|loaf|#A85B1E
donut|Fánk csokoládés|Chocolate donut|449|db|box|#6B3A1E
muffin|Áfonyás muffin|Blueberry muffin|549|db|box|#7A4A8C
cinnamon-roll|Fahéjas csiga|Cinnamon roll|549|db|box|#B06A28
turo-batyu|Túrós batyu|Cottage cheese pastry|499|db|box|#E8C766
pogacsa|Sajtos pogácsa 300 g|Cheese pogácsa 300 g|899|csomag|bag|#D98E32
wholemeal-bread|Teljes kiőrlésű kenyér|Wholemeal bread|749|db|loaf|#7A4A22
rye-bread|Rozskenyér 500 g|Rye bread 500 g|799|db|loaf|#5D3A1A
toast-bread|Toast kenyér 500 g|Toast bread 500 g|649|csomag|bag|#E8C766
brioche|Briós|Brioche|899|db|loaf|#D98E32
apple-pie|Almás pite|Apple pie|1299|db|box|#C1272D
retes|Meggyes rétes|Morello cherry strudel|699|db|box|#8E2434
hamburger-bun|Hamburger zsemle 4 db|Burger buns 4 pcs|649|csomag|bag|#E0B36A
tortilla|Tortilla lap 6 db|Tortilla wraps 6 pcs|799|csomag|bag|#EAD9A8
kakaos-csiga|Kakaós csiga|Cocoa swirl pastry|499|db|box|#4A2A14
"""),
"dairy": ("Tejtermék", "Dairy", "#0050AA", 9, 130, -0.85, """
milk|Friss tej 1 l|Fresh milk 1 l|449|l|carton|#0050AA
yogurt|Görög joghurt 400 g|Greek yogurt 400 g|549|db|tub|#35B6E8
kefir|Kefir 450 g|Kefir 450 g|429|db|bottle|#7FB3D5
tejfol|Tejföl 20% 330 g|Sour cream 20% 330 g|549|db|tub|#F2A93B
turo|Túró 250 g|Cottage cheese 250 g|699|csomag|bag|#EAF2F8
butter|Vaj 200 g|Butter 200 g|999|db|box|#F5D90A
margarine|Margarin 500 g|Margarine 500 g|749|db|tub|#F2C500
gouda|Gouda sajt 400 g|Gouda cheese 400 g|1499|csomag|bag|#F2A93B
edam|Edámi sajt 400 g|Edam cheese 400 g|1399|csomag|bag|#E8833A
mozzarella|Mozzarella 125 g|Mozzarella 125 g|549|csomag|bag|#EAF2F8
feta|Feta sajt 200 g|Feta cheese 200 g|899|doboz|box|#7FB3D5
parmesan|Parmezán 100 g|Parmesan 100 g|1199|csomag|bag|#C9A227
cream-cheese|Krémsajt 200 g|Cream cheese 200 g|649|doboz|box|#35B6E8
whipped-cream|Habtejszín 200 ml|Whipping cream 200 ml|599|db|carton|#B03A48
chocolate-milk|Kakaós tej 500 ml|Chocolate milk 500 ml|449|db|bottle|#6B3A1E
oat-drink|Zabital 1 l|Oat drink 1 l|699|l|carton|#C9A86A
eggs|Tojás 10 db|Eggs 10 pcs|999|doboz|box|#E8C766
skyr|Skyr natúr 350 g|Skyr natural 350 g|749|db|tub|#0050AA
pudding|Vaníliapuding 4 db|Vanilla pudding 4 pcs|699|csomag|box|#F2C500
cheese-slices|Szeletelt sajt 200 g|Cheese slices 200 g|799|csomag|bag|#F07D12
brie|Brie sajt 125 g|Brie cheese 125 g|899|doboz|box|#EAD9A8
fruit-yogurt|Gyümölcsjoghurt 4 db|Fruit yogurt 4 pcs|799|csomag|box|#E23B4E
"""),
"meat": ("Hús és felvágott", "Meat & cold cuts", "#E30613", 4, 70, -1.0, """
chicken|Csirkemellfilé|Chicken breast fillet|2199|kg|tray|#E8836B
ham|Füstölt sonka 200 g|Smoked ham 200 g|999|csomag|bag|#B03A48
pork-chop|Sertéskaraj|Pork loin chops|1999|kg|tray|#D98A8A
minced-pork|Darált sertéshús 500 g|Minced pork 500 g|1299|csomag|tray|#C46A6A
minced-beef|Darált marhahús 500 g|Minced beef 500 g|2199|csomag|tray|#9E2B25
beef-steak|Marha steak|Beef steak|5999|kg|tray|#7A1F1F
turkey-breast|Pulykamellfilé|Turkey breast fillet|2499|kg|tray|#E8B4A0
duck-leg|Kacsacomb|Duck leg|3499|kg|tray|#B06A4A
kolbasz|Csemege kolbász 400 g|Mild sausage 400 g|1799|csomag|bag|#8E2A1E
salami|Téliszalámi 400 g|Winter salami 400 g|2999|csomag|bag|#6E1423
bacon|Bacon szalonna 200 g|Bacon 200 g|1099|csomag|bag|#C45A4A
virsli|Virsli 400 g|Frankfurters 400 g|999|csomag|bag|#D97B5A
majkrem|Májkrém 3 db|Liver pâté 3 pcs|649|csomag|box|#7A4A22
smoked-ribs|Füstölt oldalas|Smoked pork ribs|2299|kg|tray|#9E4A2A
chicken-wings|Csirkeszárny|Chicken wings|1199|kg|tray|#E8A13A
whole-chicken|Egész csirke|Whole chicken|1299|kg|bag|#EAD9A8
fasirt|Fasírtgolyó 500 g|Meatballs 500 g|1499|csomag|tray|#8E5A2A
prosciutto|Prosciutto sonka 100 g|Prosciutto ham 100 g|1499|csomag|bag|#B03A48
hurka|Véres hurka|Blood sausage|1499|kg|tray|#4A1F1F
salmon|Lazacfilé|Salmon fillet|6999|kg|tray|#F08A5D
pork-loin|Sertés szűzpecsenye|Pork tenderloin|2999|kg|tray|#D98A8A
cheese-sausage|Sajtos virsli 300 g|Cheese frankfurters 300 g|899|csomag|bag|#E8833A
"""),
"frozen": ("Fagyasztott", "Frozen", "#35B6E8", 60, 55, -1.25, """
icecream|Vanília fagylalt 1 l|Vanilla ice cream 1 l|1499|db|tub|#F6C6D9
pizza|Fagyasztott pizza|Frozen pizza|1799|db|box|#E8A13A
fries|Hasábburgonya 1 kg|French fries 1 kg|999|csomag|bag|#F2C500
frozen-peas|Zöldborsó 450 g|Garden peas 450 g|549|csomag|bag|#43A047
mixed-veg|Vegyes zöldség 450 g|Mixed vegetables 450 g|599|csomag|bag|#7CB342
spinach|Parajkrém 450 g|Creamed spinach 450 g|649|csomag|bag|#2E7D32
sweetcorn|Csemegekukorica 450 g|Sweetcorn 450 g|649|csomag|bag|#F5D90A
berry-mix|Erdei gyümölcs mix 300 g|Forest berry mix 300 g|899|csomag|bag|#6B3FA0
fish-fingers|Halrudacska 450 g|Fish fingers 450 g|1499|doboz|box|#35B6E8
breaded-cheese|Rántott sajt 400 g|Breaded cheese 400 g|1299|doboz|box|#F2A93B
derelye|Szilvás derelye 600 g|Plum dumplings 600 g|1099|csomag|bag|#5B2A86
ice-lolly|Jégkrém pálcikás 6 db|Ice lollies 6 pcs|999|doboz|box|#E23B4E
sorbet|Mangó szorbet 500 ml|Mango sorbet 500 ml|1299|db|tub|#F59E2E
chicken-nuggets|Csirke nuggets 500 g|Chicken nuggets 500 g|1499|csomag|bag|#E8A13A
lasagne|Marhahúsos lasagne 400 g|Beef lasagne 400 g|1499|doboz|box|#B03A48
spring-rolls|Tavaszi tekercs 400 g|Spring rolls 400 g|1199|doboz|box|#7CB342
shrimp|Garnélarák 250 g|Prawns 250 g|2499|csomag|bag|#F08A5D
frozen-broccoli|Brokkoli 450 g|Broccoli florets 450 g|699|csomag|bag|#2E7D32
puff-pastry|Leveles tészta 275 g|Puff pastry 275 g|549|csomag|bag|#EAD9A8
frozen-strudel|Almás rétes 600 g|Apple strudel 600 g|1099|doboz|box|#C1272D
"""),
"drinks": ("Ital", "Drinks", "#7C4DBE", 120, 110, -1.0, """
water|Ásványvíz 1,5 l|Mineral water 1.5 l|249|db|bottle|#35B6E8
cola|Cola üdítő 1,75 l|Cola 1.75 l|649|db|bottle|#3A1F14
orange-juice|Narancslé 1 l|Orange juice 1 l|699|l|carton|#F07D12
apple-juice|Almalé 1 l|Apple juice 1 l|649|l|carton|#C9A227
lemonade|Limonádé 1,5 l|Lemonade 1.5 l|549|db|bottle|#F5D90A
iced-tea|Jeges tea barack 1,5 l|Peach iced tea 1.5 l|599|db|bottle|#E8833A
energy-drink|Energiaital 250 ml|Energy drink 250 ml|399|db|can|#1A1A2E
beer|Láger sör 0,5 l|Lager beer 0.5 l|449|db|can|#C9A227
beer-zero|Alkoholmentes sör 0,5 l|Alcohol-free beer 0.5 l|399|db|can|#7FB3D5
white-wine|Fehérbor 0,75 l|White wine 0.75 l|1499|üveg|bottle|#8FAE5A
red-wine|Vörösbor 0,75 l|Red wine 0.75 l|1699|üveg|bottle|#6E1423
sparkling-wine|Pezsgő 0,75 l|Sparkling wine 0.75 l|1999|üveg|bottle|#C9A227
coffee-beans|Szemes kávé 1 kg|Coffee beans 1 kg|4999|csomag|bag|#4A2A14
ground-coffee|Őrölt kávé 250 g|Ground coffee 250 g|1499|csomag|bag|#6B3A1E
tea-bags|Fekete tea 25 filter|Black tea 25 bags|699|doboz|box|#8E2A1E
cocoa|Kakaópor 200 g|Cocoa powder 200 g|899|csomag|bag|#4A2A14
szorp|Málnaszörp 0,7 l|Raspberry syrup 0.7 l|999|üveg|bottle|#C2185B
tonic|Tonik 1 l|Tonic water 1 l|549|db|bottle|#2E7D8C
soda|Szódavíz 1,5 l|Soda water 1.5 l|299|db|bottle|#B0D8E8
smoothie|Epres smoothie 250 ml|Strawberry smoothie 250 ml|649|db|bottle|#E23B4E
"""),
"dry": ("Szárazáru", "Pantry", "#8D6E63", 180, 60, -0.8, """
spaghetti|Spagetti 500 g|Spaghetti 500 g|499|csomag|bag|#E8C766
penne|Penne tészta 500 g|Penne pasta 500 g|499|csomag|bag|#E8C766
rice|Hosszúszemű rizs 1 kg|Long-grain rice 1 kg|799|csomag|bag|#EAF2F8
flour|Finomliszt 1 kg|Plain flour 1 kg|349|csomag|bag|#F5F0E0
sugar|Kristálycukor 1 kg|Granulated sugar 1 kg|449|csomag|bag|#EAF2F8
salt|Étkezési só 1 kg|Table salt 1 kg|249|csomag|bag|#7FB3D5
sunflower-oil|Napraforgó olaj 1 l|Sunflower oil 1 l|899|l|bottle|#F2C500
olive-oil|Extra szűz olívaolaj 500 ml|Extra virgin olive oil 500 ml|2499|üveg|bottle|#5A7A2A
vinegar|Ételecet 10% 1 l|Vinegar 10% 1 l|349|l|bottle|#D8E8D0
passata|Paradicsompüré 500 g|Tomato passata 500 g|549|üveg|jar|#C1272D
canned-tomatoes|Hámozott paradicsom konzerv|Canned peeled tomatoes|499|db|can|#D92323
canned-beans|Vörösbab konzerv|Canned kidney beans|449|db|can|#8E2A1E
canned-corn|Csemegekukorica konzerv|Canned sweetcorn|449|db|can|#F5D90A
tuna|Tonhalkonzerv 160 g|Canned tuna 160 g|899|db|can|#2E7D8C
oats|Zabpehely 500 g|Rolled oats 500 g|549|csomag|bag|#C9A86A
muesli|Gyümölcsös müzli 750 g|Fruit muesli 750 g|1299|csomag|bag|#B03A48
cornflakes|Kukoricapehely 500 g|Cornflakes 500 g|999|doboz|box|#F2A93B
honey|Akácméz 500 g|Acacia honey 500 g|2499|üveg|jar|#E8A13A
jam|Sárgabarack lekvár 400 g|Apricot jam 400 g|899|üveg|jar|#F07D12
peanut-butter|Mogyoróvaj 350 g|Peanut butter 350 g|1199|üveg|jar|#B06A28
ketchup|Ketchup 500 g|Ketchup 500 g|699|db|bottle|#D92323
mayo|Majonéz 400 g|Mayonnaise 400 g|799|üveg|jar|#F5E9B8
mustard|Mustár 350 g|Mustard 350 g|499|üveg|jar|#E8C766
lentils|Lencse 500 g|Lentils 500 g|649|csomag|bag|#8D6E4A
"""),
"sweets": ("Édesség és snack", "Sweets & snacks", "#C2185B", 120, 80, -1.2, """
milk-chocolate|Tejcsokoládé 100 g|Milk chocolate 100 g|449|db|box|#6B3A1E
dark-chocolate|Étcsokoládé 70% 100 g|Dark chocolate 70% 100 g|549|db|box|#2A1408
wafer|Ostya csokoládés 200 g|Chocolate wafers 200 g|649|csomag|bag|#B06A28
biscuits|Vajas keksz 200 g|Butter biscuits 200 g|599|csomag|bag|#E8C766
cookies|Csokis keksz 200 g|Chocolate chip cookies 200 g|699|csomag|bag|#8E5A2A
gummy|Gumicukor 200 g|Gummy bears 200 g|549|csomag|bag|#E23B4E
lollipop|Nyalóka| Lollipop|199|db|bag|#E8833A
chewing-gum|Rágógumi menta|Mint chewing gum|399|csomag|box|#43A047
chips-paprika|Paprikás chips 150 g|Paprika crisps 150 g|649|csomag|bag|#D92323
chips-salt|Sós chips 150 g|Salted crisps 150 g|649|csomag|bag|#F2C500
tortilla-chips|Tortilla chips 200 g|Tortilla chips 200 g|749|csomag|bag|#E8A13A
peanuts|Sós földimogyoró 200 g|Salted peanuts 200 g|599|csomag|bag|#C9A227
cashew|Kesudió 150 g|Cashew nuts 150 g|1299|csomag|bag|#D8C7A8
trail-mix|Diákcsemege 200 g|Trail mix 200 g|999|csomag|bag|#7A4A22
popcorn|Mikrós pattogatott kukorica|Microwave popcorn|449|csomag|bag|#F5D90A
ropi|Sós ropi 150 g|Salted pretzel sticks 150 g|399|csomag|bag|#B06A28
rice-cakes|Rizstallér 130 g|Rice cakes 130 g|549|csomag|bag|#EAD9A8
protein-bar|Fehérjeszelet 60 g|Protein bar 60 g|699|db|box|#1A1A2E
"""),
"household": ("Háztartás", "Household", "#00838F", 365, 45, -0.7, """
toilet-paper|Toalettpapír 16 tekercs|Toilet paper 16 rolls|1999|csomag|bag|#7FB3D5
paper-towel|Papírtörlő 2 tekercs|Kitchen towel 2 rolls|799|csomag|bag|#EAF2F8
dish-soap|Mosogatószer 500 ml|Washing-up liquid 500 ml|599|db|bottle|#43A047
laundry|Mosószer gél 2 l|Laundry gel 2 l|2999|db|bottle|#0050AA
fabric-softener|Öblítő 1,5 l|Fabric softener 1.5 l|1499|db|bottle|#C2185B
all-purpose-cleaner|Általános tisztítószer 1 l|All-purpose cleaner 1 l|899|db|bottle|#F07D12
bathroom-cleaner|Fürdőszobai tisztítószer|Bathroom cleaner|999|db|bottle|#35B6E8
bleach|Fehérítő 1 l|Bleach 1 l|649|db|bottle|#EAF2F8
trash-bags|Szemeteszsák 60 l 20 db|Bin liners 60 l 20 pcs|899|tekercs|box|#37474F
foil|Alufólia 20 m|Aluminium foil 20 m|699|doboz|box|#B0BEC5
baking-paper|Sütőpapír 8 m|Baking paper 8 m|599|doboz|box|#D8C7A8
sponge|Mosogatószivacs 5 db|Scouring sponges 5 pcs|449|csomag|bag|#F2C500
dish-brush|Mosogatókefe|Dish brush|399|db|box|#43A047
hand-soap|Folyékony szappan 500 ml|Liquid hand soap 500 ml|699|db|bottle|#7CB342
shampoo|Sampon 400 ml|Shampoo 400 ml|999|db|bottle|#7C4DBE
shower-gel|Tusfürdő 500 ml|Shower gel 500 ml|899|db|bottle|#00838F
toothpaste|Fogkrém 75 ml|Toothpaste 75 ml|699|db|box|#35B6E8
deodorant|Dezodor 150 ml|Deodorant 150 ml|1199|db|can|#37474F
sunscreen|Naptej SPF 50 200 ml|Sunscreen SPF 50 200 ml|2499|db|bottle|#F2A93B
wet-wipes|Nedves törlőkendő 72 db|Wet wipes 72 pcs|799|csomag|bag|#B0D8E8
"""),
"nonfood": ("Non-food", "Non-food", "#5E35B1", 730, 25, -1.1, """
socks|Sportzokni 5 pár|Sports socks 5 pairs|1499|csomag|bag|#37474F
tshirt|Férfi póló|Men's t-shirt|2999|db|clothing|#0050AA
leggings|Női leggings|Women's leggings|3999|db|clothing|#1A1A2E
running-shoes|Futócipő|Running shoes|9999|pár|box|#E30613
backpack|Hátizsák 20 l|Backpack 20 l|5999|db|bag|#2E7D32
kulacs|Sportkulacs 750 ml|Sports bottle 750 ml|1999|db|bottle|#00838F
lunch-box|Ételhordó doboz|Food container|1499|db|box|#43A047
frying-pan|Serpenyő 28 cm|Frying pan 28 cm|4999|db|box|#263238
pot|Fazék fedővel 5 l|Pot with lid 5 l|7999|db|box|#78909C
knife-set|Késkészlet 5 db|Knife set 5 pcs|6999|készlet|box|#37474F
cutting-board|Vágódeszka bambusz|Bamboo cutting board|2499|db|box|#C9A86A
towels|Törölköző 2 db|Towels 2 pcs|3499|csomag|bag|#35B6E8
bedding|Ágyneműhuzat garnitúra|Bedding set|6999|garnitúra|bag|#7C4DBE
pillow|Párna 70x90 cm|Pillow 70x90 cm|3999|db|bag|#EAF2F8
candle|Illatgyertya| Scented candle|1499|db|jar|#C2185B
led-bulb|LED izzó E27|LED bulb E27|999|db|box|#F5D90A
batteries-aa|Elem AA 8 db|AA batteries 8 pcs|1299|csomag|box|#F07D12
notebook|Füzet A4 80 lap|Notebook A4 80 pages|899|db|box|#0050AA
plush|Plüssmackó|Plush teddy bear|3999|db|bag|#B07D4F
"""),
"parkside": ("Parkside barkács", "Parkside DIY", "#00594F", 1095, 14, -1.35, """
parkside-pabs-20li|Parkside PABS 20-Li akkus fúró-csavarozó készlet|Parkside PABS 20-Li cordless drill driver set|19999|készlet|tool-drill|#00594F
parkside-psbsa-20li|Parkside PSBSA 20-Li akkus ütvefúró-csavarozó|Parkside PSBSA 20-Li cordless hammer drill|16999|db|tool-drill|#00594F
parkside-passk-20li|Parkside PASSK 20-Li akkus ütvecsavarozó|Parkside PASSK 20-Li cordless impact wrench|29999|db|tool-drill|#00594F
parkside-pdssa-20li|Parkside PDSSA 20-Li akkus ütvecsavarozó|Parkside PDSSA 20-Li cordless impact driver|16999|db|tool-drill|#00594F
parkside-pabsp-20li|Parkside Performance PABSP 20-Li brushless fúró|Parkside Performance PABSP 20-Li brushless drill|24999|db|tool-drill|#1A1A1A
parkside-psbsap-20li|Parkside Performance PSBSAP 20-Li ütvefúró készlet|Parkside Performance PSBSAP 20-Li hammer drill set|39999|készlet|tool-drill|#1A1A1A
parkside-pas-4|Parkside PAS 4 akkus csavarozó|Parkside PAS 4 cordless screwdriver|9999|db|tool-small|#00594F
parkside-pbsa-12|Parkside PBSA 12 akkus fúró-csavarozó|Parkside PBSA 12 cordless drill driver|12999|db|tool-drill|#00594F
parkside-pwsa-20li|Parkside PWSA 20-Li akkus sarokcsiszoló|Parkside PWSA 20-Li cordless angle grinder|19999|db|tool-grinder|#00594F
parkside-pws-125|Parkside PWS 125 sarokcsiszoló 1200 W|Parkside PWS 125 angle grinder 1200 W|12999|db|tool-grinder|#00594F
parkside-phksa-20li|Parkside PHKSA 20-Li akkus kézi körfűrész|Parkside PHKSA 20-Li cordless circular saw|24999|db|tool-saw|#00594F
parkside-pstk-800|Parkside PSTK 800 dekopírfűrész|Parkside PSTK 800 jigsaw|12999|db|tool-saw|#00594F
parkside-pssa-20li|Parkside PSSA 20-Li akkus kardfűrész|Parkside PSSA 20-Li cordless reciprocating saw|19999|db|tool-long|#00594F
parkside-multitool|Parkside akkus multiszerszám 20 V|Parkside cordless multi-tool 20 V|17999|db|tool-small|#00594F
parkside-compressor|Parkside kompresszor 24 l|Parkside air compressor 24 l|44999|db|tool-machine|#00594F
parkside-pressure-washer|Parkside magasnyomású mosó 140 bar|Parkside pressure washer 140 bar|39999|db|tool-machine|#00594F
parkside-chainsaw|Parkside akkus láncfűrész 20 V|Parkside cordless chainsaw 20 V|34999|db|tool-long|#00594F
parkside-hedge-trimmer|Parkside PAHE 20-Li akkus sövénynyíró|Parkside PAHE 20-Li cordless hedge trimmer|24999|db|tool-long|#00594F
parkside-lawn-mower|Parkside elektromos fűnyíró 1400 W|Parkside electric lawn mower 1400 W|39999|db|tool-machine|#00594F
parkside-grass-trimmer|Parkside akkus fűszegélynyíró 20 V|Parkside cordless grass trimmer 20 V|17999|db|tool-long|#00594F
parkside-socket-set|Parkside dugókulcs-készlet 216 részes|Parkside socket set 216 pcs|24999|készlet|tool-case|#00594F
parkside-bit-set|Parkside bit- és fúrókészlet 71 részes|Parkside bit and drill set 71 pcs|9999|készlet|tool-case|#00594F
parkside-screwdriver-set|Parkside csavarhúzó készlet 15 részes|Parkside screwdriver set 15 pcs|6999|készlet|tool-case|#00594F
parkside-laser-level|Parkside Performance szintezőlézer 3x360°|Parkside Performance laser level 3x360°|39999|db|tool-small|#1A1A1A
parkside-laser-measure|Parkside lézeres távolságmérő|Parkside laser distance meter|9999|db|tool-small|#00594F
parkside-work-trousers|Parkside munkásnadrág|Parkside work trousers|9999|db|clothing|#37474F
parkside-work-jacket|Parkside munkáskabát|Parkside work jacket|12999|db|clothing|#00594F
parkside-gloves|Parkside munkakesztyű|Parkside work gloves|1999|pár|clothing|#1A1A1A
parkside-safety-shoes|Parkside munkavédelmi cipő S3|Parkside safety shoes S3|14999|pár|box|#1A1A1A
parkside-battery-4ah|Parkside X20V akkumulátor 4 Ah|Parkside X20V battery 4 Ah|12999|db|battery|#00594F
parkside-battery-2ah|Parkside X20V akkumulátor 2 Ah|Parkside X20V battery 2 Ah|7999|db|battery|#00594F
parkside-charger|Parkside X20V gyorstöltő|Parkside X20V fast charger|6999|db|battery|#1A1A1A
parkside-orbital-sander|Parkside excentercsiszoló|Parkside random orbit sander|14999|db|tool-small|#00594F
parkside-belt-sander|Parkside PBTS 370 szalagcsiszoló|Parkside PBTS 370 belt sander|19999|db|tool-small|#00594F
parkside-heat-gun|Parkside hőlégfúvó 2000 W|Parkside heat gun 2000 W|9999|db|tool-drill|#00594F
parkside-welder|Parkside inverteres hegesztő|Parkside inverter welder|34999|db|tool-machine|#00594F
parkside-wet-dry-vac|Parkside száraz-nedves porszívó 20 l|Parkside wet & dry vacuum 20 l|24999|db|tool-machine|#00594F
parkside-mitre-saw|Parkside gérvágó fűrész|Parkside mitre saw|39999|db|tool-saw|#00594F
parkside-work-light|Parkside Performance LED munkalámpa|Parkside Performance LED work light|12999|db|tool-small|#1A1A1A
parkside-tool-case|Parkside szerszámosláda 3 részes|Parkside tool case set 3 pcs|14999|készlet|tool-case|#1A1A1A
parkside-hammer-drill|Parkside Performance akkus fúró-vésőkalapács|Parkside Performance cordless rotary hammer|29999|db|tool-drill|#1A1A1A
parkside-paint-sprayer|Parkside festékszóró rendszer|Parkside paint spray system|19999|db|tool-machine|#00594F
parkside-leaf-blower|Parkside akkus lombfúvó 20 V|Parkside cordless leaf blower 20 V|17999|db|tool-long|#00594F
parkside-pruning-saw|Parkside akkus ágfűrész 20 V|Parkside cordless pruning saw 20 V|22999|db|tool-long|#00594F
"""),
}
HERO = ["banana","tomato","croissant","bread","milk","yogurt","chicken","ham","icecream","pizza","water","cola"]

# ---------------- renderer (1024 supersample -> 512) ----------------
S = 1024
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
def font(sz, bold=True): return ImageFont.truetype(FB if bold else FR, sz)
def hx(c): return tuple(int(c[i:i+2], 16) for i in (1, 3, 5))
def mix(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def shade(c, t):  # t>0 lighten, t<0 darken
    return mix(c, (255,255,255), t) if t > 0 else mix(c, (0,0,0), -t)

def vgrad(size, top, bottom):
    strip = Image.new("RGB", (1, 256))
    px = strip.load()
    for y in range(256):
        px[0, y] = mix(top, bottom, y / 255)
    return strip.resize(size)

def rounded_mask(size, r):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0]-1, size[1]-1], r, fill=255)
    return m

def paste_grad(base, box, top, bottom, r=28):
    w, h = box[2]-box[0], box[3]-box[1]
    g = vgrad((w, h), top, bottom)
    base.paste(g, (box[0], box[1]), rounded_mask((w, h), r))

def poly_grad(base, pts, top, bottom):
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    box = (min(xs), min(ys), max(xs), max(ys))
    w, h = box[2]-box[0], box[3]-box[1]
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).polygon([(x-box[0], y-box[1]) for x, y in pts], fill=255)
    base.paste(vgrad((w, h), top, bottom), (box[0], box[1]), m)

def wrap(d, text, f, maxw):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= maxw or not cur: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def fit_font(d, text, maxw, start=52, maxlines=3):
    sz = start
    while sz > 26:
        f = font(sz)
        lines = wrap(d, text, f, maxw)
        if len(lines) <= maxlines and all(d.textlength(l, font=f) <= maxw for l in lines):
            return f, lines
        sz -= 4
    f = font(26); return f, wrap(d, text, f, maxw)[:maxlines]

def label(d, box, name, unit, cat_color, brand="FRESH FORECAST"):
    x0, y0, x1, y1 = box
    d.rounded_rectangle(box, 26, fill=(255,255,255), outline=(0,0,0), width=0)
    d.rounded_rectangle([x0, y0, x1, y0+54], 26, fill=cat_color)
    d.rectangle([x0, y0+28, x1, y0+54], fill=cat_color)
    bs = 30
    while bs > 16 and d.textlength(brand, font=font(bs)) > x1-x0-28: bs -= 2
    d.text(((x0+x1)/2, y0+27), brand, font=font(bs), fill=(255,255,255), anchor="mm")
    avail = y1 - y0 - 54 - 46
    sz = 54
    while sz > 24:
        f = font(sz); lines = wrap(d, name, f, x1-x0-44)
        if len(lines) <= 3 and len(lines)*(sz+8) <= avail: break
        sz -= 4
    f = font(sz); lines = wrap(d, name, f, x1-x0-44)[:3]
    lh = f.size + 8
    ty = y0 + 60 + max(0, (avail-len(lines)*lh)//2)
    for l in lines:
        d.text(((x0+x1)/2, ty+lh/2), l, font=f, fill=(16,32,56), anchor="mm"); ty += lh
    uf = font(32, False)
    d.text(((x0+x1)/2, y1-34), unit, font=uf, fill=(90,107,130), anchor="mm")

def tag(d, name, unit, cat_color):
    # hanging price-tag style plate for produce / tools / clothing
    box = [112, 806, 912, 972]
    sh = Image.new("RGBA", (256, 256), (0,0,0,0))
    ImageDraw.Draw(sh).rounded_rectangle([(box[0]+8)//4, (box[1]+12)//4, (box[2]+8)//4, (box[3]+12)//4], 8, fill=(10,30,60,70))
    return sh.filter(ImageFilter.GaussianBlur(3)).resize((S,S)), box

def draw_tag(base, d, name, unit, cat_color, brand="FRESH FORECAST"):
    sh, box = tag(d, name, unit, cat_color)
    base.alpha_composite(sh)
    d = ImageDraw.Draw(base)
    d.rounded_rectangle(box, 30, fill=(255,255,255), outline=shade(cat_color, -0.1), width=5)
    d.rounded_rectangle([box[0], box[1], box[0]+26, box[3]], 13, fill=cat_color)
    d.rectangle([box[0]+13, box[1], box[0]+26, box[3]], fill=cat_color)
    f, lines = fit_font(d, name, 700, 50, 2)
    lh = f.size + 6
    ty = box[1] + (box[3]-box[1]-len(lines)*lh)//2 - 16
    for l in lines:
        d.text((box[0]+58, ty+lh/2), l, font=f, fill=(16,32,56), anchor="lm"); ty += lh
    d.text((box[0]+58, box[3]-30), brand + "  ·  " + unit, font=font(28, False),
           fill=(90,107,130), anchor="lm")
    return d

def highlight(base, box, alpha=70):
    ov = Image.new("RGBA", (256, 256), (0,0,0,0))
    ImageDraw.Draw(ov).rounded_rectangle([b//4 for b in box], 10, fill=(255,255,255,alpha))
    base.alpha_composite(ov.filter(ImageFilter.GaussianBlur(5)).resize((S,S)))

def base_canvas(cat_color):
    img = vgrad((S, S), (250,252,255), mix(cat_color, (255,255,255), 0.82)).convert("RGBA")
    # soft radial glow behind product
    glow = Image.new("RGBA", (256, 256), (0,0,0,0))
    ImageDraw.Draw(glow).ellipse([32, 22, 224, 212], fill=(255,255,255,110))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(16)).resize((S,S)))
    sh = Image.new("RGBA", (256, 256), (0,0,0,0))
    ImageDraw.Draw(sh).ellipse([52, 188, 204, 210], fill=(10,30,60,80))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(7)).resize((S,S)))
    return img

GREEN = hx("#00594F"); BLACK = (26,26,26); RED = hx("#E30613")

def tool_body(d, base, color, kind):
    dark = shade(color, -0.35); lite = shade(color, 0.22)
    if kind in ("tool-drill",):
        # main body, chuck, handle, battery
        poly_grad(base, [(250,300),(640,300),(700,360),(700,470),(250,470)], lite, dark)
        d = ImageDraw.Draw(base)
        d.polygon([(700,330),(812,382),(812,428),(700,452)], fill=(60,64,70))       # chuck housing
        d.polygon([(812,382),(856,394),(856,418),(812,428)], fill=(140,148,158))     # bit holder
        d.rectangle([856,402,902,410], fill=(90,96,104))
        for i in range(5): d.line([(292+i*26,330),(292+i*26,440)], fill=dark, width=10)  # vents
        d.rounded_rectangle([330,470,500,720], 36, fill=BLACK)                        # handle
        for i in range(4): d.line([(352,540+i*42),(478,520+i*42)], fill=(70,70,70), width=9)
        d.rounded_rectangle([500,486,566,566], 16, fill=RED)                          # trigger
        d.rounded_rectangle([292,706,560,792], 22, fill=BLACK)                        # battery
        d.rounded_rectangle([292,706,560,736], 14, fill=color)
        for i in range(3): d.ellipse([330+i*44,748,356+i*44,774], fill=(80,220,120))
        d.text((520,388), "PARKSIDE", font=font(46), fill=(255,255,255), anchor="mm")
        highlight(base, [280,312,640,360], 55)
    elif kind == "tool-grinder":
        poly_grad(base, [(230,360),(660,360),(720,420),(660,520),(230,520)], lite, dark)
        d = ImageDraw.Draw(base)
        d.ellipse([600,300,920,620], fill=(150,156,164), outline=(90,96,104), width=6)  # disc
        d.ellipse([688,388,832,532], fill=(190,196,204), outline=(120,126,134), width=4)
        d.ellipse([736,436,784,484], fill=(60,64,70))
        d.pieslice([584,284,936,636], 180, 330, fill=BLACK)                            # guard
        d.rounded_rectangle([250,520,430,700], 34, fill=BLACK)
        for i in range(4): d.line([(272,566+i*34),(408,550+i*34)], fill=(70,70,70), width=8)
        d.rounded_rectangle([216,686,470,766], 20, fill=BLACK)
        d.text((440,442), "PARKSIDE", font=font(42), fill=(255,255,255), anchor="mm")
        highlight(base, [260,374,620,420], 55)
    elif kind == "tool-saw":
        d.ellipse([470,330,890,750], fill=(170,176,184), outline=(100,106,114), width=6)  # blade
        for a in range(0, 360, 12):
            r1, r2 = 206, 224
            cx, cy = 680, 540
            d.line([(cx+r1*math.cos(math.radians(a)), cy+r1*math.sin(math.radians(a))),
                    (cx+r2*math.cos(math.radians(a)), cy+r2*math.sin(math.radians(a)))],
                   fill=(100,106,114), width=7)
        d.ellipse([560,420,800,660], fill=(200,206,214))
        d.ellipse([648,508,712,572], fill=(60,64,70))
        poly_grad(base, [(170,300),(640,300),(700,380),(560,520),(170,520)], lite, dark)
        d = ImageDraw.Draw(base)
        d.rounded_rectangle([220,520,390,706], 34, fill=BLACK)
        d.rounded_rectangle([190,692,440,772], 20, fill=BLACK)
        for i in range(4): d.line([(250+i*30,340),(250+i*30,470)], fill=dark, width=9)
        d.text((400,412), "PARKSIDE", font=font(44), fill=(255,255,255), anchor="mm")
        highlight(base, [200,314,600,362], 55)
    elif kind == "tool-long":
        poly_grad(base, [(150,340),(520,340),(580,420),(520,560),(150,560)], lite, dark)
        d = ImageDraw.Draw(base)
        d.rounded_rectangle([520,408,940,478], 34, fill=(120,126,134))                 # bar
        for x in range(545, 925, 34):
            d.polygon([(x,478),(x+16,478),(x+8,502)], fill=(80,86,94))                # teeth
        d.rounded_rectangle([210,560,380,730], 34, fill=BLACK)
        d.rounded_rectangle([180,716,430,792], 20, fill=BLACK)
        d.arc([240,250,520,470], 180, 360, fill=BLACK, width=34)                       # top handle
        for i in range(4): d.ellipse([250+i*52,600,276+i*52,626], fill=(80,220,120))
        d.text((345,452), "PARKSIDE", font=font(42), fill=(255,255,255), anchor="mm")
        highlight(base, [180,354,500,402], 55)
    elif kind == "tool-case":
        poly_grad(base, [(180,330),(844,330),(844,760),(180,760)], shade(color,0.12), shade(color,-0.3))
        d = ImageDraw.Draw(base)
        d.rounded_rectangle([180,330,844,452], 30, fill=BLACK)
        d.rounded_rectangle([392,246,632,348], 40, outline=BLACK, width=34)           # handle
        for x in (300, 660):
            d.rounded_rectangle([x,420,x+72,540], 14, fill=(150,156,164), outline=(90,96,104), width=4)
            d.rectangle([x+22,468,x+50,512], fill=(60,64,70))
        for i in range(6): d.line([(230+i*108,600),(230+i*108,716)], fill=shade(color,-0.25), width=12)
        d.text((512,392), "PARKSIDE", font=font(52), fill=(255,255,255), anchor="mm")
        highlight(base, [210,470,814,530], 45)
    elif kind == "tool-machine":
        poly_grad(base, [(230,300),(794,300),(794,640),(230,640)], lite, dark)
        d = ImageDraw.Draw(base)
        d.rounded_rectangle([230,300,794,404], 30, fill=BLACK)
        d.arc([330,180,694,420], 180, 360, fill=BLACK, width=32)
        for cx in (330, 694):
            d.ellipse([cx-78,612,cx+78,768], fill=(30,30,30))
            d.ellipse([cx-34,656,cx+34,724], fill=(150,156,164))
        d.ellipse([452,452,572,572], fill=(240,244,248), outline=(60,64,70), width=6)  # gauge
        d.line([(512,512),(556,476)], fill=RED, width=9)
        for i in range(5): d.line([(280+i*30,470),(280+i*30,590)], fill=dark, width=10)
        d.text((512,354), "PARKSIDE", font=font(48), fill=(255,255,255), anchor="mm")
        highlight(base, [260,420,764,478], 45)
    elif kind == "battery":
        poly_grad(base, [(300,300),(724,300),(724,740),(300,740)], shade(color,0.15), shade(color,-0.35))
        d = ImageDraw.Draw(base)
        d.rounded_rectangle([392,216,632,318], 24, fill=BLACK)
        for i in range(4): d.rectangle([430+i*46,244,462+i*46,290], fill=(190,196,204))
        d.rounded_rectangle([300,560,724,640], 18, fill=BLACK)
        for i in range(4): d.ellipse([360+i*78,582,404+i*78,626], fill=(80,220,120))
        d.text((512,428), "PARKSIDE", font=font(52), fill=(255,255,255), anchor="mm")
        d.text((512,500), "X 20 V TEAM", font=font(40), fill=(255,255,255), anchor="mm")
        highlight(base, [330,320,470,720], 50)
    else:  # tool-small
        poly_grad(base, [(260,300),(700,300),(780,420),(700,640),(300,640),(220,460)], lite, dark)
        d = ImageDraw.Draw(base)
        d.ellipse([600,380,760,540], fill=BLACK)
        d.ellipse([648,428,712,492], fill=(255,240,180))
        d.rounded_rectangle([330,640,560,760], 24, fill=BLACK)
        for i in range(4): d.line([(300+i*30,360),(300+i*30,560)], fill=dark, width=10)
        d.rounded_rectangle([470,430,600,520], 16, fill=(16,40,36))
        d.text((535,476), "20V", font=font(44), fill=(120,255,170), anchor="mm")
        d.text((455,352), "PARKSIDE", font=font(40), fill=(255,255,255), anchor="mm")
        highlight(base, [290,316,660,366], 55)
    return ImageDraw.Draw(base)

def render(item, cat):
    cat_name, cat_en, cat_hex, shelf, base_dem, elas = cat
    cat_color = hx(cat_hex); color = hx(item["color"]); form = item["form"]
    img = base_canvas(cat_color); d = ImageDraw.Draw(img)
    name, unit = item["name"], item["unit"]
    lite, dark = shade(color, 0.28), shade(color, -0.28)
    if form == "bottle":
        d.rounded_rectangle([452,150,572,226], 14, fill=dark)                          # cap
        for i in range(6): d.line([(470+i*18,158),(470+i*18,218)], fill=shade(color,-0.45), width=6)
        poly_grad(img, [(462,226),(562,226),(640,360),(640,790),(384,790),(384,360)], lite, dark)
        d = ImageDraw.Draw(img)
        highlight(img, [414,380,478,760], 65); d = ImageDraw.Draw(img)
        label(d, [396,452,628,716], name, unit, cat_color)
    elif form == "carton":
        poly_grad(img, [(340,300),(684,300),(684,800),(340,800)], lite, dark)
        poly_grad(img, [(340,300),(512,176),(684,300)], shade(color,0.42), lite)       # gable
        poly_grad(img, [(684,300),(764,232),(764,732),(684,800)], dark, shade(color,-0.45))  # side
        poly_grad(img, [(512,176),(592,108),(764,232),(684,300)], shade(color,0.1), shade(color,-0.15))
        d = ImageDraw.Draw(img)
        d.line([(512,176),(512,300)], fill=shade(color,-0.2), width=5)
        highlight(img, [368,330,428,770], 55); d = ImageDraw.Draw(img)
        label(d, [362,438,662,724], name, unit, cat_color)
    elif form == "box":
        poly_grad(img, [(250,330),(720,330),(720,800),(250,800)], lite, dark)          # front
        poly_grad(img, [(250,330),(340,238),(810,238),(720,330)], shade(color,0.45), lite)  # top
        poly_grad(img, [(720,330),(810,238),(810,708),(720,800)], dark, shade(color,-0.48)) # side
        d = ImageDraw.Draw(img)
        highlight(img, [282,360,350,770], 50); d = ImageDraw.Draw(img)
        label(d, [282,452,688,742], name, unit, cat_color)
    elif form == "bag":
        poly_grad(img, [(320,240),(704,240),(744,800),(280,800)], lite, dark)
        d = ImageDraw.Draw(img)
        for x in range(320, 704, 32):  # crimped top
            d.polygon([(x,240),(x+32,240),(x+16,196)], fill=dark)
        d.rectangle([292,756,732,800], fill=dark)
        for i in range(4): d.line([(380+i*80,300),(360+i*80,740)], fill=shade(color,-0.14), width=10)
        highlight(img, [340,300,420,730], 55); d = ImageDraw.Draw(img)
        label(d, [330,430,694,712], name, unit, cat_color)
    elif form == "jar":
        d.rounded_rectangle([352,196,672,286], 18, fill=dark)                          # lid
        for i in range(10): d.line([(376+i*30,206),(376+i*30,276)], fill=shade(color,-0.45), width=8)
        poly_grad(img, [(340,286),(684,286),(684,800),(340,800)], lite, dark)
        d = ImageDraw.Draw(img)
        highlight(img, [372,330,438,760], 70); d = ImageDraw.Draw(img)
        label(d, [362,448,662,724], name, unit, cat_color)
    elif form == "can":
        poly_grad(img, [(356,240),(668,240),(668,800),(356,800)], lite, dark)
        d = ImageDraw.Draw(img)
        d.ellipse([356,196,668,284], fill=(196,202,210), outline=(120,126,134), width=5)
        d.ellipse([452,222,572,258], fill=(160,166,174), outline=(110,116,124), width=4)
        for y in (330, 716): d.line([(356,y),(668,y)], fill=shade(color,-0.35), width=8)
        highlight(img, [392,300,462,770], 75); d = ImageDraw.Draw(img)
        label(d, [374,440,650,700], name, unit, cat_color)
    elif form == "tub":
        poly_grad(img, [(300,330),(724,330),(672,800),(352,800)], lite, dark)
        d = ImageDraw.Draw(img)
        d.ellipse([284,262,740,372], fill=shade(color,0.45), outline=dark, width=5)   # lid
        d.ellipse([360,288,664,346], fill=shade(color,0.6))
        highlight(img, [360,400,440,750], 55); d = ImageDraw.Draw(img)
        label(d, [352,470,672,730], name, unit, cat_color)
    elif form == "tray":
        poly_grad(img, [(220,420),(804,420),(740,790),(284,790)], shade(color,0.35), dark)
        d = ImageDraw.Draw(img)
        # contents blobs under film
        import random
        rng = random.Random(item["id"])
        for _ in range(26):
            cx, cy = rng.randint(300,724), rng.randint(470,700); r = rng.randint(34,62)
            d.ellipse([cx-r,cy-r,cx+r,cy+r], fill=shade(color, rng.uniform(-0.15,0.3)))
            d.ellipse([cx-r//2,cy-r//2,cx-r//6,cy-r//6], fill=shade(color,0.42))
        d.rounded_rectangle([220,420,804,492], 24, fill=shade(color,-0.2))             # rim
        ov = Image.new("RGBA", (S,S), (0,0,0,0))
        ImageDraw.Draw(ov).polygon([(300,420),(520,420),(380,790),(240,790)], fill=(255,255,255,52))
        img.alpha_composite(ov); d = ImageDraw.Draw(img)
        label(d, [332,540,692,756], name, unit, cat_color)
    elif form == "produce":
        import random
        rng = random.Random(item["id"])
        # crate
        poly_grad(img, [(210,560),(814,560),(764,800),(260,800)], hx("#B07D4F"), hx("#7A4A22"))
        d = ImageDraw.Draw(img)
        for i in range(4): d.line([(240,620+i*48),(784,620+i*48)], fill=hx("#5D3A1A"), width=9)
        for row, (cy, n, r) in enumerate([(520,5,86),(408,4,92),(300,3,96)]):
            for i in range(n):
                cx = 512 + (i-(n-1)/2)*(r*1.72)
                c = shade(color, rng.uniform(-0.12,0.16))
                d.ellipse([cx-r,cy-r,cx+r,cy+r], fill=c, outline=shade(c,-0.25), width=4)
                d.ellipse([cx-r*0.55,cy-r*0.62,cx-r*0.05,cy-r*0.12], fill=shade(c,0.45))
                d.polygon([(cx,cy-r+4),(cx+22,cy-r-26),(cx+40,cy-r+8)], fill=hx("#2E7D32"))  # leaf
        d = draw_tag(img, d, name, unit, cat_color)
    elif form == "loaf":
        poly_grad(img, [(230,420),(794,420),(794,760),(230,760)], lite, dark)
        d = ImageDraw.Draw(img)
        d.pieslice([230,250,794,590], 180, 360, fill=lite)                             # domed top
        for i in range(4):  # scoring slashes
            x = 340+i*110
            d.line([(x,360),(x+64,300)], fill=shade(color,-0.3), width=16)
            d.line([(x,352),(x+64,292)], fill=shade(color,0.5), width=7)
        highlight(img, [280,330,420,700], 45); d = ImageDraw.Draw(img)
        label(d, [332,540,692,748], name, unit, cat_color)
    elif form == "clothing":
        poly_grad(img, [(392,220),(632,220),(820,360),(700,500),(700,800),(324,800),(324,500),(204,360)],
                  lite, dark)
        d = ImageDraw.Draw(img)
        d.pieslice([432,180,592,320], 0, 180, fill=shade(color,-0.35))                 # collar
        for i in range(5): d.line([(360,560+i*48),(664,560+i*48)], fill=shade(color,-0.16), width=9)
        highlight(img, [360,300,450,760], 45); d = ImageDraw.Draw(img)
        d = draw_tag(img, d, name, unit, cat_color,
                     "PARKSIDE" if item.get("parkside") else "FRESH FORECAST")
    elif form.startswith("tool") or form == "battery":
        d = tool_body(d, img, color, form)
        d = draw_tag(img, d, name, unit, cat_color, "PARKSIDE")
    else:
        label(d, [300,400,724,700], name, unit, cat_color)
    return img.convert("RGB").resize((512, 512), Image.LANCZOS)

def build():
    items, cats = [], []
    for cid, (hu, en, chex, shelf, base_dem, elas, raw) in RAW.items():
        cats.append({"id": cid, "name": hu, "nameEn": en, "color": chex})
        for line in raw.strip().splitlines():
            pid, name, name_en, price, unit, form, color = [p.strip() for p in line.split("|")]
            h = int(hashlib.md5(pid.encode()).hexdigest()[:8], 16)
            var = 0.55 + (h % 100) / 100.0           # 0.55..1.54 deterministic
            hero = pid in HERO
            items.append({
                "id": pid, "name": name, "nameEn": name_en, "category": cid,
                "price": int(price), "unit": unit, "form": form, "color": color,
                "stock": int(base_dem * var * (1.6 if hero else 1.1)),
                "baseDemand": round(base_dem * var, 1),
                "elasticity": round(elas - ((h >> 8) % 40) / 100.0, 2),
                "shelfLifeDays": shelf,
                "hero": hero, "parkside": cid == "parkside",
                "image": ("assets/sprites/v14/products/%s.png" % pid) if hero
                         else ("assets/sprites/v14/catalog/%s.png" % pid),
            })
    return items, cats

def main():
    items, cats = build()
    ids = [i["id"] for i in items]
    assert len(ids) == len(set(ids)), "duplicate ids"
    assert len(items) >= 210, len(items)
    assert sum(1 for i in items if i["parkside"]) >= 40
    assert [i["id"] for i in items if i["hero"]] and \
        set(i["id"] for i in items if i["hero"]) == set(HERO)
    # render non-hero packshots
    catmap = {c["id"]: (RAW[c["id"]][0], RAW[c["id"]][1], RAW[c["id"]][2],
                        RAW[c["id"]][3], RAW[c["id"]][4], RAW[c["id"]][5]) for c in cats}
    for i in items:
        if not i["hero"]:
            render(i, catmap[i["category"]]).save(os.path.join(OUT_IMG, i["id"] + ".png"))
    # contact sheet: first 4 per category + extra Parkside (sample)
    sample = []
    for c in cats:
        pool = [i for i in items if i["category"] == c["id"] and not i["hero"]]
        sample += pool[:(10 if c["id"] == "parkside" else 4)]
    cols, thumb = 6, 256
    rows = math.ceil(len(sample) / cols)
    sheet = Image.new("RGB", (cols*thumb, rows*(thumb+34)), (240,244,248))
    sd = ImageDraw.Draw(sheet)
    for n, i in enumerate(sample):
        x, y = (n % cols)*thumb, (n//cols)*(thumb+34)
        sheet.paste(Image.open(os.path.join(OUT_IMG, i["id"] + ".png")).resize((thumb, thumb)), (x, y))
        sd.text((x+8, y+thumb+6), i["id"][:34], font=font(19, False), fill=(16,32,56))
    sheet.save(os.path.join(GAME, "assets/sprites/v14/catalog-contact-sheet.jpg"), quality=88)
    # catalog-data.js (classic script, file:// safe, Node-testable)
    js = """/*
 * Fresh Forecast — bővített termékkatalógus (D sáv, generálva:
 * tools/generate_catalog.py — ne kézzel szerkeszd, futtasd újra a generátort).
 *
 * %d termék, %d kategória, ebből %d Parkside barkács.
 * A 12 hős SKU (hero:true) a mély szimuláció magja, képük:
 * assets/sprites/v14/products/<id>.png (Meshy, párhuzamos sáv).
 * A többi termék képe: assets/sprites/v14/catalog/<id>.png (512x512 packshot).
 * Árak: tájékoztató/szimulált HUF. Parkside modellnevek nyilvánosan
 * ellenőrizve (lidl.de, toolie.hu, pepita.hu, rankito.hu, ajanlatok.hu);
 * a Vercel parkside-catalog projekt nem volt elérhető (404).
 *
 * Mezők: id, name (HU), nameEn, category, price (HUF), unit, stock,
 * baseDemand (db/nap), elasticity (negatív), shelfLifeDays,
 * hero, parkside, image, form, color.
 * Használat: <script src="catalog-data.js"></script> -> window.FF_CATALOG,
 * window.FF_CATEGORIES. Node-ban: module.exports.
 */
(function (global) {
  'use strict';
  var FF_CATEGORIES = %s;
  var FF_CATALOG = %s;
  global.FF_CATEGORIES = FF_CATEGORIES;
  global.FF_CATALOG = FF_CATALOG;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { FF_CATALOG: FF_CATALOG, FF_CATEGORIES: FF_CATEGORIES };
  }
})(typeof window !== 'undefined' ? window : globalThis);
""" % (len(items), len(cats), sum(1 for i in items if i["parkside"]),
       json.dumps(cats, ensure_ascii=False, indent=2),
       json.dumps(items, ensure_ascii=False, indent=2))
    with open(os.path.join(GAME, "catalog-data.js"), "w", encoding="utf-8") as f:
        f.write(js)
    from collections import Counter
    print("total", len(items), Counter(i["category"] for i in items))
    print("parkside", sum(1 for i in items if i["parkside"]),
          "hero", sum(1 for i in items if i["hero"]),
          "images", len([i for i in items if not i["hero"]]))

if __name__ == "__main__":
    main()
