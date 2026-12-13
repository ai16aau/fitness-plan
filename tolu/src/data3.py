import json,sys
sys.path.insert(0,'/home/claude/mum/plan')
from data import weeks,RULES,PROGRESS,DAYS,DAYNAME
LOCS=["Gym","Home"];ALL=LOCS
def V(where,name,equip,img,start,cue,reps=None,kg=True,unit=None,how=None,load=None):
    d=dict(where=where,name=name,equip=equip,img=img,start=start,cue=cue,reps=reps,kg=kg,unit=unit)
    if how:d["how"]=how
    if load:d["load"]=load
    return d
def X(id,sets,reps,variants,unit="reps"):return dict(id=id,sets=sets,reps=reps,v=variants,unit=unit)
ST="kg on the stack"
LEG=lambda i:X(i,3,"12 to 15",[V(["Gym"],"Leg press","machine","Leg_Press","A light setting you could do 20 times","Push through your whole foot, straighten your legs without locking your knees, lower slowly.",how="Back flat on the pad, feet hip-width in the middle of the platform. Release the safety handles before you start and put them back after.",load="kg on the machine"),
  V(["Home"],"Sit-to-stand squat","chair","Bodyweight_Squat","Bodyweight","Sit back until you lightly touch the chair, then stand up tall. Use your hands on your thighs if you need to.",how="Stand in front of a sturdy chair, feet hip-width apart, arms crossed or straight out in front.",kg=False)])
CHEST=lambda i:X(i,3,"12 to 15",[V(["Gym"],"Chest press machine","machine","Leverage_Chest_Press","Lightest or second-lightest setting","Push the handles forward, breathe out, return slowly.",how="Set the seat so the handles are level with the middle of your chest. Back against the pad.",load=ST),
  V(["Home"],"Incline push-up (kitchen worktop)","worktop","Incline_Push-Up","Hands on the kitchen worktop","Body in a straight line, lower your chest towards the edge, push back up.",how="Hands on the edge of the worktop, shoulder-width apart, walk your feet back until your body is at a slant.",kg=False)])
ROW=lambda i:X(i,3,"12 to 15",[V(["Gym"],"Seated cable row","cable","Seated_Cable_Rows","A light setting","Sit tall, pull the handle to your stomach, squeeze your shoulder blades, return slowly.",how="Feet on the foot plates, knees slightly bent, close-grip handle.",load=ST),
  V(["Home"],"Lying back raise","mat","Superman","Bodyweight","Lift your chest and arms a few centimetres off the floor, hold for a second, lower. Small and gentle.",how="Lie face down on a mat or carpet, arms by your sides or in front.",kg=False)])
BRIDGE=lambda i:X(i,2,"12 to 15",[V(ALL,"Glute bridge","mat","Butt_Lift_Bridge","Bodyweight","Squeeze your bottom and lift your hips until your body is straight from shoulders to knees, pause, lower slowly.",how="Lie on your back, knees bent, feet flat and hip-width apart, arms by your sides.",kg=False)])
BUG=lambda i:X(i,2,"6 to 8 per side",[V(ALL,"Dead bug","mat","Dead_Bug","Bodyweight","Lower one heel to the floor while keeping your lower back pressed down, return, then the other side. Slow and controlled.",how="Lie on your back, arms pointing at the ceiling, knees bent at 90 degrees above your hips. Start with just the legs if the arms feel like too much.",kg=False)])
PULL=lambda i:X(i,3,"12 to 15",[V(["Gym"],"Lat pulldown","cable","Wide-Grip_Lat_Pulldown","A light setting","Pull the bar down to your upper chest, elbows down and back, return slowly.",how="Sit with the knee pad snug on your thighs, hands a bit wider than your shoulders.",load=ST),
  V(["Home"],"Lying back raise","mat","Superman","Bodyweight","Lift your chest and arms a few centimetres, hold for a second, lower.",how="Lie face down on a mat or carpet.",kg=False)])
SQ=lambda i:X(i,3,"10 to 12",[V(["Gym"],"Goblet squat to a bench","dumbbell","Goblet_Squat","One 4 kg dumbbell","Sit back until you touch the bench, then stand up tall. Chest up.",how="Hold one dumbbell upright against your chest with both hands. Stand in front of a bench, feet slightly wider than hips.",load="kg (one dumbbell)"),
  V(["Home"],"Sit-to-stand squat","chair","Bodyweight_Squat","Bodyweight","Sit back until you lightly touch the chair, then stand up tall.",how="Stand in front of a sturdy chair, feet hip-width apart.",kg=False)])
SHOULD=lambda i:X(i,2,"12 to 15",[V(["Gym"],"Shoulder press machine","machine","Leverage_Shoulder_Press","Lightest setting","Press up without locking your elbows, lower slowly.",how="Set the seat so the handles start at shoulder height. Back against the pad.",load=ST),
  V(["Home"],"Incline push-up (kitchen worktop)","worktop","Incline_Push-Up","Hands on the kitchen worktop","Body straight, lower your chest towards the edge, push back up.",kg=False)])
CURL=lambda i:X(i,2,"12 to 15",[V(["Gym"],"Seated leg curl","machine","Seated_Leg_Curl","Lightest setting","Bend your knees to pull the pad down, return slowly.",how="Knees lined up with the machine's pivot, pad just above your heels, thigh pad snug.",load=ST),
  V(["Home"],"Glute bridge","mat","Butt_Lift_Bridge","Bodyweight","Lift your hips, pause, lower slowly.",kg=False)])
PLANK=lambda i:X(i,2,"15 to 30",[V(ALL,"Plank on knees","mat","Plank","Knees down","Elbows under shoulders, body straight from head to knees, breathe normally. Build up to holding it on your toes later.",how="Kneel on a mat, forearms on the floor.",kg=False)],unit="secs")
S={}
WALKNOTE="Walking day: a brisk 20 to 30 minute walk (or treadmill or bike), at a pace where you can talk but not sing. Log it under Walk, cardio, sport or class."
S["Sun"]=dict(title="Full body A",list=[LEG("a_leg"),CHEST("a_chest"),ROW("a_row"),BRIDGE("a_bridge"),BUG("a_bug")],note="Warm up with 5 minutes on the treadmill or bike first.")
S["Mon"]=dict(title="Walk",list=[],note=WALKNOTE)
S["Tue"]=dict(title="Full body B",list=[SQ("b_sq"),PULL("b_pull"),SHOULD("b_sh"),CURL("b_curl"),PLANK("b_plank")],note="Warm up with 5 minutes on the treadmill or bike first.")
S["Wed"]=dict(title="Walk",list=[],note=WALKNOTE)
S["Thu"]=dict(title="Full body A",list=[LEG("c_leg"),CHEST("c_chest"),ROW("c_row"),BRIDGE("c_bridge"),BUG("c_bug")],note="Warm up with 5 minutes on the treadmill or bike first.")
S["Fri"]=dict(title="Walk",list=[],note=WALKNOTE)
S["Sat"]=dict(title="Rest or gentle activity",list=[],note="Rest, or something gentle you enjoy: a walk, swimming, gardening or stretching.")
for d in S:S[d]["cls"]="Optional: a walk, swim, class or Apple Fitness+ session"
EQUIP=["machine","cable","dumbbell","dumbbells","bench","mat","bodyweight","chair","other"]
ACTTYPES=[["Walking",["Walk","Dog walk","Treadmill walk","Hike"]],
 ["Cardio",["Exercise bike","Outdoor cycling","Cross trainer","Rowing machine","Stair climber","Treadmill jog","Water aerobics"]],
 ["Sports",["Swimming","Tennis","Pickleball","Golf","Badminton","Bowling","Dance","Table tennis","Archery"]],
 ["Mind and body",["Yoga","Pilates","Tai chi","Stretching"]],
 ["Classes",["Gym class","Apple Fitness+ workout","Aqua class"]],["Other",["Gardening","Other"]]]
DATA=dict(classes=[],acttypes=ACTTYPES,equip=EQUIP,weeks=weeks,sess=S,rules=RULES,progress=PROGRESS,days=DAYS,daynames=DAYNAME,locs=LOCS)
json.dump(DATA,open("data3.json","w"),ensure_ascii=False)
ids=sorted({v["img"] for s in S.values() for x in s["list"] for v in x["v"]})
json.dump(ids,open("ids.json","w"));print(ids)
