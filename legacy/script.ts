class Lessons {
    lessons = [];
    cliccableLessons = [];
    lessonsList = document.querySelector(".w-full.text-lg.mb-4.overflow-auto")
    start;

    fastLessons = {
        obiettivi: "obiettivi",
        fine_lezione: "test di fine lezione",
        dispensa: "dispensa"  
    }

    

    constructor() {
        this.start = 0;
    }

    set Lessons(lessonsList) {
        this.lessons = lessonsList;
    }

    get Lessons() {
        return this.lessons;
    }

    set CliccableLessons(cliccableLessonsList: any) {
        this.cliccableLessons = cliccableLessonsList;
    }


}

class Pillows {
    pillows = [];
    cliccablePillows = [];
    constructor() {
        this.pillows = [];
        this.cliccablePillows = [];
    }
}

class Countdown {
    constructor() {
    }

    printCountdown(c: number) {
        console.log(`Inizio riproduzione tra ${c} ${c == 1 ? "secondo" : "secondi"}`);
    }

    countdown(callback: () => void) {
    callback();
    let countdown = 10;
    const countdownInterval = setInterval(() => {
      console.clear();
      this.printCountdown(countdown);
      countdown--;
      if (countdown < 0) {
        clearInterval(countdownInterval);
        console.clear();
      }
    }, 1000)
  }
}

class Timer {
    time: number;
    timeToWait: number;

    constructor() {
        this.time = 0;
        this.timeToWait = 5000;
    }
}

class Button {

}

class TotalDuration {}

