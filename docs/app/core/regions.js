
const T                          = {
  CA: "BC=British Columbia,AB=Alberta,SK=Saskatchewan,MB=Manitoba,ON=Ontario,QC=Québec,NB=New Brunswick,NS=Nova Scotia,PE=Prince Edward Island,NL=Newfoundland and Labrador,YT=Yukon,NT=Northwest Territories,NU=Nunavut",
  US: "AL=Alabama,AK=Alaska,AZ=Arizona,AR=Arkansas,CA=California,CO=Colorado,CT=Connecticut,DE=Delaware,DC=Washington DC,FL=Florida,GA=Georgia,HI=Hawaii,ID=Idaho,IL=Illinois,IN=Indiana,IA=Iowa,KS=Kansas,KY=Kentucky,LA=Louisiana,ME=Maine,MD=Maryland,MA=Massachusetts,MI=Michigan,MN=Minnesota,MS=Mississippi,MO=Missouri,MT=Montana,NE=Nebraska,NV=Nevada,NH=New Hampshire,NJ=New Jersey,NM=New Mexico,NY=New York,NC=North Carolina,ND=North Dakota,OH=Ohio,OK=Oklahoma,OR=Oregon,PA=Pennsylvania,RI=Rhode Island,SC=South Carolina,SD=South Dakota,TN=Tennessee,TX=Texas,UT=Utah,VT=Vermont,VA=Virginia,WA=Washington,WV=West Virginia,WI=Wisconsin,WY=Wyoming",
  MX: "AGU=Aguascalientes,BCN=Baja California,BCS=Baja California Sur,CAM=Campeche,CHP=Chiapas,CHH=Chihuahua,COA=Coahuila,COL=Colima,CMX=Mexico City,DUR=Durango,GUA=Guanajuato,GRO=Guerrero,HID=Hidalgo,JAL=Jalisco,MEX=State of Mexico,MIC=Michoacán,MOR=Morelos,NAY=Nayarit,NLE=Nuevo León,OAX=Oaxaca,PUE=Puebla,QUE=Querétaro,ROO=Quintana Roo,SLP=San Luis Potosí,SIN=Sinaloa,SON=Sonora,TAB=Tabasco,TAM=Tamaulipas,TLA=Tlaxcala,VER=Veracruz,YUC=Yucatán,ZAC=Zacatecas",
};
export const REGION                                                     = {};
for (const c of Object.keys(T)             ) for (const p of T[c].split(",")) { const [k, name] = p.split("="); REGION[k] = { name, country: c }; }
export const countryOf = (code        )               => REGION[code]?.country ?? "";
export const regionName = (code        ) => REGION[code]?.name ?? "an unmapped area";
const plain = (s        ) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const BY = new Map(Object.entries(REGION).map(([k, v]) => [v.country + plain(v.name), k])); BY.set("MXmexico", "MEX"); BY.set("MXciudad de mexico", "CMX"); BY.set("MXveracruz-llave", "VER"); BY.set("USdistrict of columbia", "DC"); BY.set("CAnewfoundland", "NL");
/** Turns a place search result's country and state into our code. */
export const codeFor = (country        , admin        ) => BY.get(country + plain(admin || "")) || "";
