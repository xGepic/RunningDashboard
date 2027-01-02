# Running Dashboard

A personal dashboard for one runner. It shows their long-term running history and their progress toward an upcoming goal race, using data from their Garmin watch.

## Language

### Runs

**Athlete**:
The single person whose running data the dashboard shows.
_Avoid_: User, runner, account

**Run**:
A Garmin activity with a running activity type (road, trail or treadmill). Races are Runs and are not treated differently.
_Avoid_: Activity (when only runs are meant), workout, session

**Activity**:
Any entry on Garmin Connect, of any sport. The dashboard ignores Activities that are not Runs, Rides or Swims.

**Ride**:
A Garmin activity with a cycling activity type: road, virtual, gravel or mountain bike (e-bike rides are not Rides). Rides are listed in the Ride history, with their Avg Speed, and each has a page of its own; they never count toward totals, Training Weeks, Streaks, Records or goals, and only show in Training Time and in their day on the Calendar beside the Runs.
_Avoid_: Cycle, bike ride, workout

**Virtual Ride**:
A Ride recorded as virtual or indoor cycling, e.g. on Zwift. All other Rides are outdoor Rides, by their sport type alone, so a trainer session recorded as an ordinary Ride counts as outdoor. The Ride history can list only the one or the other.
_Avoid_: Indoor ride, trainer ride

**Swim**:
A Garmin activity with a swimming activity type, in a pool or open water. Swims are listed in the Swim history, with their Swim Pace, and each has a page of its own; like Rides, they never count toward totals, Training Weeks, Streaks, Records or goals, and only show in Training Time and in their day on the Calendar beside the Runs.
_Avoid_: Swim workout, session

**Swim Pace**:
A Swim's Moving Time per 100 metres, written as min:ss /100m.
_Avoid_: Pace (on its own, for Swims), Avg Speed

**Listed Activity**:
A Ride or a Swim: an Activity the dashboard stores only to show it in its history, on its own page, in Training Time and in its day on the Calendar, never to count it.
_Avoid_: Other activity, cross-training

**Avg Speed**:
A Ride's distance per Moving Time, in km/h (mph when the Distance Unit is miles). Rides have it instead of a Pace.
_Avoid_: Pace (for Rides), velocity

**Moving Time**:
The time during a Run (or Ride or Swim) when the Athlete was actually moving, without pauses: for a Run the time the watch's timer ran, for a Ride or Swim the time Garmin counts as moving. It is used for Pace, Avg Speed, Swim Pace and for weekly time totals.
_Avoid_: Duration, time (on its own)

**Long Run**:
The longest Run of a Training Week.
_Avoid_: LSD, long one

**Pace**:
Moving Time per kilometre, written as min:ss/km, or per mile (min:ss/mi) when the Distance Unit is miles.
_Avoid_: Speed (except when talking about Garmin's raw data)

**Distance Unit**:
Kilometres or miles, chosen by the Athlete in Settings: the unit for distances, Pace and Avg Speed wherever the dashboard shows them, and for distances the Athlete types in. Everything is still stored in metres. Swims and elevation stay in metres.
_Avoid_: Units (on its own), measurement system

**Theme**:
The dashboard's colours, picked by the Athlete in Settings: Blue (unless the Athlete picks another), Teal, Green, Orange, Red, Pink or Purple. It colours buttons, links, bars and charts, and tints the dark background, surfaces and text towards its accent; the Training Plan's Day Kinds, and met or missed targets, keep their own colours.
_Avoid_: Skin, colour scheme, dark/light mode (the dashboard is always dark)

**Shoe**:
A pair of running shoes, kept in the dashboard: the Athlete adds, renames and retires Shoes on the Shoes page, since Garmin does not send them. Each Run is logged with at most one Shoe, which its page can change. A Shoe's distance is that of its Runs. A retired Shoe keeps its Runs but is not offered for new ones.
_Avoid_: Gear (when only shoes are meant), sneaker

**Current Shoe**:
The Shoe every newly imported Run gets, picked on the Shoes page; at most one, never a retired one. A Run already imported keeps its Shoe when another becomes current.

**Temperature**:
The air temperature halfway through a Run where it started, in °C, from Open-Meteo's weather history (Garmin's list has no weather). Treadmill Runs and Runs without GPS have none.
_Avoid_: Weather (on its own), average temp (the watch's own reading)

**Maximum Distance**:
The distance after which a Shoe is due to be retired, the same for every Shoe: 700 km unless the Athlete sets another in Settings.
_Avoid_: Lifespan, mileage limit, retirement threshold

### Records

**Best Effort**:
The fastest time over a standard distance (e.g. 1k, 5k, 10k, half marathon, marathon) within a single Run, including parts of longer Runs. Reckoned from the Run's recording by elapsed time, so a pause inside the stretch counts; the thirteen distances and their names are the ones Strava had.
_Avoid_: Split, segment

**Split**:
One kilometre of a single Run, reckoned from its recording (one mile when the Distance Unit is miles), with its own Moving Time and Pace; the last Split is usually shorter. Not the same as a Best Effort.
_Avoid_: Lap, km segment

**Personal Best**:
The fastest Best Effort for a standard distance across all Runs.
_Avoid_: PR, record

### Training

**Training Week**:
A week from Monday to Sunday, the unit used for totals and charts.
_Avoid_: Calendar week, rolling 7 days

**Streak**:
The number of consecutive Training Weeks, up to the current one, that each contain at least one Run, whatever its distance. The current week only adds to it once it has a Run and only breaks it once it ends without one.
_Avoid_: Chain, run streak (as a daily streak)

**Longest Streak**:
The longest Streak across all Runs, from the Monday of its first Training Week to the Sunday of its last. Of two equally long ones it is the more recent, so the ongoing Streak becomes the Longest Streak as soon as it ties it.
_Avoid_: Best streak, record streak

**Break**:
Days the Athlete marked as off, or as easier, for a reason: an Injury, Illness, Holiday or Other, with an optional note (e.g. "Calf strain"). A Break only explains: it is shown on the Calendar, in the weekly charts of the Statistics, on the Fitness charts and in the Streak's weeks, but totals, Training Weeks, the Streak, Records and goals count as they would without it. Two Breaks never overlap, and one is at most 366 days long.
_Avoid_: Pause, time off, rest period, rest day (that is a planned Plan Day)

**Recording**:
What the watch wrote during an Activity, second by second: time, distance, position, altitude and heart rate. Garmin serves it as a FIT file; the dashboard keeps it and reckons the Run's Splits, Best Efforts and route from it. A treadmill Run's has no positions; an Activity entered by hand has none at all.
_Avoid_: FIT file (except when talking about the format), track, stream

**Training Time**:
The Moving Time of a Training Week's Runs, Rides and Swims, each sport on its own and together: how much the Athlete trained, whatever the sport. It is shown beside the running figures, never added to them, so Rides and Swims still count toward nothing.
_Avoid_: Cross-training load, total time (on its own)

**Goal Race**:
A race the Athlete is training for, with a name, a date, a distance and an optional Target Time. Only one Goal Race is upcoming (race day today or later) at a time; past Goal Races are kept for their Race Results and Training Plans.
_Avoid_: Event, target race

**Target Time**:
The finish time the Athlete wants to beat in a Goal Race.
_Avoid_: Goal time, target pace

**Race Week**:
The Training Week in which a Goal Race takes place: the last week of its Training Block.
_Avoid_: Taper week

**Race Result**:
The Best Effort over the Goal Race's distance from the longest Run on race day. If that distance has no Best Effort, the Run's elapsed time is used. With no Run on race day, there is no Race Result.
_Avoid_: Finish time, official time

**Training Block**:
The Training Weeks that lead up to a Goal Race and end with its Race Week. The Athlete sets its length with the Goal Race (e.g. 14 weeks); saving a Training Plan for the race makes it as long as the plan, and it stays that long if the plan is deleted. The Training Blocks of two Goal Races never overlap.
_Avoid_: Plan, cycle, build

### Planning

**Training Plan**:
What the Athlete intends to do during a Training Block: its Phases, each a run of weeks with a Plan Day for every day. The plan's weeks are counted back from the Race Week, not tied to calendar dates, so moving the Goal Race moves the plan. A week's planned distance is the sum of its Plan Days' distances and is shown beside the distance actually run in that Training Week; a single day is only marked done or not. The page also tells how much of the whole plan and of each Phase was run and done. A Goal Race has at most one Training Plan and keeps it after race day, with what was run in its weeks; the Training Plan page shows the upcoming Goal Race's, or an earlier one's picked from the list of Goal Races. A plan comes from a plan file the Athlete imports; on the page its Phases can be renamed, lengthened and shortened, and its days swapped, but a day is not typed in.
_Avoid_: Schedule, program, block (on its own)

**Phase**:
Consecutive weeks of a Training Plan with one purpose, named and described by the Athlete (e.g. "Base", "Taper"). A plan has one or more Phases, each at least one week long; together they are the plan's length.
_Avoid_: Cycle, mesocycle, stage

**Plan Day**:
What a Training Plan intends for one day of one of its weeks: a Day Kind, and optionally a title (e.g. "9 km Tempo"), a note (e.g. "2 km warm-up, 3×8 min, 2 km cool-down") and a distance. A Plan Day with a Run planned is done once a Run was on its day, whatever that Run was, and then shows the name and distance of the longest Run of that day in place of its note, and leads to it; a Rest day is done once it is over without a Run, a Ride or a Swim, and a Swimming day is never done. Two Plan Days change places when one is dragged onto the other, also from one week to another, and each week's planned distance follows. Beyond that it only says what was intended: Runs are never given a Day Kind, and the Long Run of a week is still its longest Run, whichever day was planned as Long.
_Avoid_: Workout, session, Running Day

**Day Kind**:
What a Plan Day is for: Rest, Easy, Quality (tempo, intervals, race pace), Long, Swimming or Test / Race. The list is fixed, and each has its own colour. Rest and Swimming days have no distance.
_Avoid_: Run Type, workout type

**Yearly Goal**:
The distance the Athlete wants to run in a calendar year, set for the current one. Once its year is over it no longer counts, but it is kept. Progress is measured against the goal spread evenly over the days of the year. The Overview shows it unless the Athlete hides it in Settings, which keeps it.
_Avoid_: Annual target, mileage goal

**Heatmap**:
Every outdoor Run's route drawn on one map, of all years or one, thin and see-through, so the roads the Athlete runs most often add up and glow. It uses each Run's simplified route, from its Recording; treadmill and virtual Runs, and Runs without GPS, are left out. Rides and Swims are never on it.
_Avoid_: Route map, global heatmap (that is everyone's)

### Fitness

**Fitness Run**:
A Run that counts toward the fitness trends: any Run except treadmill and virtual Runs (their Pace is unreliable) and Runs on a Goal Race's race day.
_Avoid_: Easy Run (Easy is a Day Kind), qualifying Run

**Aerobic Efficiency**:
How far a Fitness Run carried the Athlete per heartbeat: its grade-adjusted distance per minute divided by its average heart rate, in metres per beat. Higher is better.
_Avoid_: Efficiency Factor, EF

**Cardiac Drift**:
How much heart rate per grade-adjusted speed rises from the first half of a Long Run to the second, in %, with the km Splits halved by distance. Only Long Runs of at least 10 km that are Fitness Runs have one; up to 5% is good.
_Avoid_: Decoupling, Pa:HR

**Cadence**:
Steps per minute, both feet together, as Garmin reports it.
_Avoid_: SPM, stride rate

**Training Load**:
Garmin's score for how hard a Run was, from its heart rate; for a day, that of its Runs, summed. Treadmill Runs and race days count like any other. A Run without one (recorded without heart rate, or before October 2025, when Garmin began to reckon it) adds none. Rides and Swims never do.
_Avoid_: Relative Effort (Strava's figure, on another scale), TSS, load (on its own)

**Fitness**:
The Training Load averaged over about the last six weeks, recent days weighing more: each day moves it a 42nd of the way towards that day's load, from zero on the day of the first Run with a Training Load.
_Avoid_: CTL, chronic load

**Fatigue**:
The same over about the last week: each day moves it a 7th of the way towards that day's load.
_Avoid_: ATL, acute load, tiredness

**Form**:
Fitness minus Fatigue. Above zero the last week was lighter than the weeks before (fresher), below zero harder (loading).
_Avoid_: TSB, freshness (on its own)

**Fitness & Freshness**:
Fitness and Fatigue day by day, with Form as the gap between them, as Strava's chart of the same name, on the Fitness page; it says in words where the Athlete is in their training (building, holding steady, recovering, tapering).
_Avoid_: Performance management chart, PMC
