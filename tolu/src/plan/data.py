import datetime as dt
START = dt.date(2026,12,13)
FOCUS={1:"Learn the moves: light weights, 2 sets, stop with plenty left in the tank",2:"Easy week (holidays): 2 sets, keep it gentle",3:"Three sets now; still comfortable",
4:"Add a rep or two where it feels easy",5:"Go up a little in weight where the app suggests it",6:"Steady progress: same as last week, a little more",
7:"Easy week: 2 sets, let your body catch up",8:"Back to 3 sets; add reps where you can",9:"Small weight increases where earned",
10:"Keep it steady and consistent",11:"Your strongest weeks: small increases only",12:"Final week: notice how much easier things feel"}
TESTS=set()
weeks=[]
for n in range(1,13):
    s=START+dt.timedelta(weeks=n-1); e=s+dt.timedelta(days=6)
    typ="Deload" if n in (1,2,7) else "Normal"
    weeks.append(dict(n=n,start=s.isoformat(),end=e.isoformat(),label=f"{s.day} {s.strftime('%b')} to {e.day} {e.strftime('%b')}",ab="A" if n%2 else "B",type=typ,rir="3 to 4",test=False,focus=FOCUS[n]))
RULES=["Check with your doctor first if you have a heart condition, high blood pressure, joint or back problems, or take regular medication.",
"Stop and rest if you feel chest pain, dizziness, faintness or unusual breathlessness. Mild muscle soreness for a day or two is normal.",
"Every set should feel comfortable: finish each one knowing you could have done 3 or 4 more.",
"Warm up first with 5 minutes of easy walking or the bike.",
"Counting: for anything marked per side, 1 set = the reps on one side, then the same on the other. Type the number for one side.",
"Missed a day? Anything not done moves to the next day. If that feels like too much, tap Skip.",
"Breathe out as you push or lift, and never hold your breath."]
PROGRESS=["Start every machine on a light setting you can do 15 times with good form.","When all sets reach the top of the rep range, go up one small step in weight next time.",
"Change one thing at a time: weight or reps.","Walking days: 20 to 30 minutes at a pace where you can talk but not sing. Add 5 minutes when it feels easy."]
WEEKDAYS=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
DAYS=WEEKDAYS[START.weekday():]+WEEKDAYS[:START.weekday()]
DAYNAME=dict(Mon="Monday",Tue="Tuesday",Wed="Wednesday",Thu="Thursday",Fri="Friday",Sat="Saturday",Sun="Sunday")
