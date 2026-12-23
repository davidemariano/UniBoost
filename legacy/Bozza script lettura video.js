function minutiSecondiInSecondi(timeStr) {
    // Rimuoviamo eventuali spazi iniziali/finali
    // const trimmed = timeStr.trim();

    // Separiamo la parte minuti e la parte secondi
    const parts = timeStr.split(':');
    if (parts.length !== 2) {
        throw new Error(`Formato non valido: "${timeStr}". Use "MM:SS"`);
    }

    // Convertiamo minuti e secondi in numeri
    const minuti = Number(parts[0]);
    const secondi = Number(parts[1]);

    // Verifichiamo che siano numeri e che i secondi siano in [0, 59]
    if (
        isNaN(minuti) ||
        isNaN(secondi) ||
        !Number.isInteger(minuti) ||
        !Number.isInteger(secondi) ||
        secondi < 0 ||
        secondi > 59 ||
        minuti < 0
    ) {
        throw new Error(`Valori non validi: minuti="${parts[0]}", secondi="${parts[1]}"`);
    }

    // Calcoliamo e restituiamo il totale in secondi
    return minuti * 60 + secondi;
}



// RECUPERO LEZIONI
let lezioni = document.getElementsByClassName('block w-11/12')

let lessons = Array.from(lezioni)

// APRI TUTTE LE LEZIONI
for(let i=1; i < lessons.length; i++){
    setTimeout(()=> {
        lessons[i].click()
    }, 1000)
}

// recupero le pillole
let pillole = document.querySelectorAll('.pr-3.py-2.flex.items-center.font-normal.cursor-pointer')

let pillows = Array.from(pillole)

for(let i = 0; i < pillows.length; i++) {
	pillows[i].click()
	let hasTime = !!pillows[i].querySelector(".text-sm.text-platform-gray")
	if(hasTime) {
		let timeToWait = minutiSecondiInSecondi(pillows[i].querySelector(".text-sm.text-platform-gray")) * 1000
		setTimeout( () => {
			if(pillows.length < pillows[i+1]){
				pillows[i+1].click()
			}
			
		}, timeToWait )	
	} else {
		setTimeout( () => {
			if(pillows.length < pillows[i+1]){
				pillows[i+1].click()
			}
			
		}, 2000 )	
	}
}



















// BACKUP LETTURA OBIETTIVI
let obiettivi = Array.from(
  document.getElementsByClassName(
    "pr-3 py-2 flex items-center font-normal cursor-pointer"
  )
);

let extraTime = 1500;

obiettivi.forEach((ob) => {
  if (ob.innerText.toLowerCase() == "obiettivi") {
    extraTime += extraTime;
    setTimeout(() => {
      ob.click();
    }, extraTime);
  }
});





