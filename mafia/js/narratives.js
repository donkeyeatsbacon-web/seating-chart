/* Narration for the mayor to read aloud between phases.
   {name} is replaced with a player's name. Nothing here may give away a hidden
   fact: a quiet night never says why it was quiet, and nobody's role is named. */
(function (root) {
  'use strict';

  var N = {};

  /* Read once, before the first night. */
  N.opening = [
    "This is a small town, and small towns keep secrets badly. But somewhere among these familiar faces, a few have learned to keep theirs very well.",
    "Nobody remembers when the trouble started. A shop window broken, a debt collected at midnight, a neighbour who stopped talking. Tonight the town finds out how deep it goes.",
    "The church bell has rung every evening for a hundred years. Tonight it sounds different. Somebody in this town has made a deal they cannot take back.",
    "Welcome to a town where everyone knows everyone. That used to be a comfort. Look around the table. Not everyone here wishes you well.",
    "The last train left an hour ago and the road out is washed away. Whoever is behind the trouble in this town is still here, sitting among you.",
    "They say the Mafia never came to this town. They say a lot of things. The truth is that the Mafia has been here all along, wearing the faces of friends.",
    "It has been a hard year. Hard years make people desperate, and desperate people make bad friends. A few of your neighbours have made the worst friends of all.",
    "The mayor's office has received a letter with no signature. It reads: we are already among you. Tonight, the town learns the letter was telling the truth.",
    "Every town has a story it does not tell strangers. This is the night that story begins. Look closely at one another. Some of you are already lying.",
    "The streetlamps are lit and the shutters are closed. It looks like any other evening. It is the last ordinary evening this town will have for a while.",
    "A few people at this table shook hands in a back room and agreed on something terrible. The rest of you have only your wits and each other.",
    "Rain is coming in off the hills. The good people of this town are locking their doors, and the others are making plans. Tonight it begins.",
    "Somewhere in this town a list has been written. Your names are on it. The people who wrote it are smiling at you right now.",
    "You have lived beside these people for years. You have shared bread with them and borrowed their tools. Tonight you learn how little that tells you."
  ];

  /* Read as each day ends and night begins. */
  N.nightfall = [
    "The sun slips behind the rooftops. Doors are bolted, lamps are turned low, and the town pretends to sleep.",
    "Night comes down like a lid on a box. Whatever happens now happens in the dark.",
    "One by one the windows go black. Somewhere a dog barks, and then thinks better of it.",
    "The town goes home. Some to rest, some to worry, and some to work.",
    "Evening settles over the square. The talk is done for today. The night will have its own say.",
    "The clock in the square strikes the hour, and the streets empty as if on command.",
    "Darkness fills the lanes. Every creak on the stairs tonight will sound like a footstep.",
    "The lamplighter makes his round, and behind him the shadows close in again.",
    "Supper is eaten in silence. Chairs are pushed against doors. The town waits for morning.",
    "The last shutter closes. Nobody says goodnight any more. They just hope to say good morning.",
    "The moon goes behind a cloud, as if it would rather not watch.",
    "The day's arguments still hang in the air as the town turns in. Nobody feels any safer for them.",
    "Night again. The honest and the dishonest lie awake alike, each for their own reasons.",
    "The streets belong to the cats now, and to whoever else is out there.",
    "A cold wind comes down the main street and takes the last of the daylight with it.",
    "The town draws its curtains. Behind some of them people are praying. Behind others they are planning.",
    "Somewhere a key turns twice in a lock. Somewhere else a door is quietly left open.",
    "The fog rolls in from the river and swallows the town a street at a time.",
    "Lights out. The town holds its breath and listens.",
    "The bell rings curfew. Good people go inside. What walks the streets after that is another matter.",
    "The sky turns the colour of an old bruise, and then there is no colour at all.",
    "Another night. The town has stopped asking whether something will happen and started asking to whom.",
    "The fires burn down to embers. Every house keeps one eye open.",
    "Night falls quickly at this time of year. Tonight it seems to fall faster than usual.",
    "The square stands empty under the stars. By morning it will be full of questions again.",
    "Everyone walks home a little faster than they need to, and nobody walks alone if they can help it.",
    "The town closes its eyes. Not everyone in it does."
  ];

  /* Read in the morning when someone was killed. */
  N.death = [
    "The milk was still on the doorstep at noon. When the neighbours finally went in, they found that {name} would not be needing it.",
    "The town wakes to bad news. {name} did not come down to breakfast, and never will again.",
    "A window was left open on the high street last night. This morning {name} was found beneath it.",
    "The baker noticed first. {name} never missed the morning loaf. Today the loaf went unclaimed.",
    "Morning. The church bell tolls slowly, and everyone counts. It is tolling for {name}.",
    "There was a light on in {name}'s house all night. Nobody thought to wonder why until it was far too late.",
    "They found {name} at dawn. The door had not been forced. Whoever came calling was let in.",
    "The town gathers in the square and looks for one face that is not there. {name} is gone.",
    "A hat was found floating in the river this morning. It belonged to {name}. So, it turned out, did the rest.",
    "{name} had told a friend, only yesterday, that something felt wrong. This morning the town knows that {name} was right.",
    "The sun comes up on an empty chair. {name} has been taken in the night.",
    "Nobody heard a thing. Nobody ever does. But {name} is dead all the same.",
    "The priest was sent for at first light, and came out of {name}'s house shaking his head.",
    "Somebody settled an account in the small hours. The price was {name}.",
    "The morning paper has a black border today. The name inside it is {name}.",
    "{name} was seen walking home alone last night. {name} was not seen arriving.",
    "A neighbour heard a chair fall over around midnight and thought nothing of it. This morning {name} was found beside it.",
    "The town counts heads and comes up one short. It does not take long to learn that the missing one is {name}.",
    "The shutters at {name}'s house stay closed this morning. They will stay closed from now on.",
    "Dawn breaks grey and quiet. Too quiet at {name}'s door, where nobody answers the knock.",
    "The Mafia did their work well last night. {name} never saw the morning.",
    "A note was pinned to the town notice board before sunrise. It said only: one fewer. It meant {name}.",
    "The town had hoped for a peaceful night. The town was wrong. {name} is dead.",
    "The undertaker was woken early. He has measured many of his neighbours over the years. Today he measures {name}.",
    "They are sweeping broken glass from the step of {name}'s house this morning, and speaking in whispers.",
    "The rooster crowed as usual. Everything else about this morning is wrong. {name} has been killed.",
    "{name} locked the door, checked the windows, and went to bed. It was not enough.",
    "A dog howled outside {name}'s house until sunrise. When the town came to see why, they understood.",
    "The night took its payment, as the town feared it would. This time it took {name}.",
    "Flowers have already been left on {name}'s doorstep. Nobody admits to leaving them.",
    "The postman found the door ajar and called out twice. {name} did not answer, and will not answer again.",
    "Word travels down the street faster than the sunlight: it was {name}. Last night it was {name}."
  ];

  /* Read in the morning when nobody died. Must not say or hint why. */
  N.quiet = [
    "Morning comes, and with it something the town had not dared to expect: everyone is still here.",
    "The town counts heads. Then counts again. Nobody is missing.",
    "Dawn finds every door closed and every bed occupied. The night passed without a death.",
    "The church bell rings the hour and nothing else. No one died last night.",
    "People come out onto their doorsteps and look up and down the street. One by one, every neighbour appears.",
    "The undertaker slept late this morning. He was not needed.",
    "It was a still night. Nobody knows what to make of that.",
    "The sun rises on a full town. Some call it luck. Others are not so sure it was luck at all.",
    "No screams, no broken glass, no empty chair at breakfast. The town does not know whether to cheer or to worry.",
    "Everybody wakes. It ought to be good news. Why does the silence feel so heavy?",
    "The night gave nothing away. Everyone who went to bed got up again.",
    "The baker sells every loaf this morning. All his customers came.",
    "A quiet night. In this town, quiet has started to feel like a question.",
    "Morning, and all are accounted for. Whatever was abroad last night left empty-handed, or was never abroad at all.",
    "The town meets in the square and finds it is exactly as large as it was yesterday.",
    "Nothing happened last night. The town is beginning to learn that nothing can mean a great many things.",
    "Every shutter opens this morning. Every one.",
    "The night watchman reports nothing to report. He says it twice, as if he does not believe it either.",
    "The town wakes whole. People smile at each other, and then wonder who is smiling back.",
    "Not a soul was lost in the night. The square fills with relief, and under the relief, suspicion.",
    "The rooster crows over a town with no new graves to dig.",
    "For once the morning brings no bad news. The town turns it over carefully, like a coin that might be false.",
    "Everyone answers when their name is called. The night has kept its hands to itself.",
    "A peaceful night. The question nobody wants to ask aloud is why.",
    "The doors open, the neighbours nod to each other, and nobody has to be carried anywhere. Not today.",
    "The town expected to mourn this morning. Instead it stands about, unsure what to do with itself."
  ];

  /* Read to open the day's discussion. */
  N.discuss = [
    "The town gathers in the square. Somebody here knows more than they are saying. It is time to talk.",
    "Coffee is poured, and accusations with it. Speak up, and watch who stays silent.",
    "The floor is open. Say what you saw, say what you suspect, and listen for the lie.",
    "Every face in the square is a friend's face. That is exactly the problem. Talk it through.",
    "The town has one weapon, and it is this conversation. Use it well.",
    "Look at your neighbours. Who is too calm? Who is too eager? The debate begins.",
    "Rumours have been running round the town since dawn. Now is the time to say them out loud.",
    "The meeting is called to order. Everyone may speak, and everyone will be judged by what they say.",
    "Somebody at this gathering is acting. The town's task is to work out who. Begin.",
    "There is no evidence but each other's words. Choose yours carefully, and weigh everyone else's.",
    "The town cannot afford another mistake. Argue it out before anyone raises a hand.",
    "The square fills. Old grudges and new suspicions take their seats side by side. Let the talk begin.",
    "Ask your questions now. The ones who dodge them are worth remembering.",
    "Daylight is the town's hour. Spend it finding out who among you is lying.",
    "People have been whispering in twos and threes all morning. Now they must say it to everyone's face.",
    "Somebody here slept soundly last night, and had every reason to. Find out who.",
    "The town has heard the news. Now it wants someone to answer for it. Discuss.",
    "Trust is running short in this town. Decide where to spend what is left of it.",
    "Every one of you has a theory. Put them on the table and see which ones survive.",
    "The benches are full and the doors are shut. Nobody leaves until the town has talked this through.",
    "Friends are looking at friends with new eyes this morning. Say what you see.",
    "The truth is somewhere in this crowd, standing very still and hoping not to be noticed. Start talking."
  ];

  /* Read when the vote is called. */
  N.vote = [
    "Enough talk. The town must decide.",
    "The arguing dies away. It is time to choose.",
    "Words have done all they can. Now comes the vote.",
    "The moment has come. Every hand will be counted, and every hand will be remembered.",
    "The town falls silent. One question remains: who?",
    "Talking is over. Let each of you answer for your own choice.",
    "The square goes quiet. Somebody's fate is about to be settled.",
    "No more speeches. The town will now say what it believes.",
    "The time for doubt has passed. The time for deciding is here.",
    "Make your choice, and may the town be right this time.",
    "The debate is closed. What happens next is on all of you.",
    "Look once more around the square. Then cast your vote.",
    "Every voice has been heard. Now the town must act on what it heard.",
    "The hour is up. The town will vote.",
    "Guilty or not, somebody may leave this square for the last time. Vote.",
    "The town has talked itself hoarse. Let the count settle it.",
    "Decide now, and decide carefully. The town has to live with it.",
    "The bell rings once for order. The vote begins."
  ];

  /* Read when a player is voted out. Must not say what they were. */
  N.out = [
    "The town has spoken. {name} is led from the square and does not look back.",
    "The count is finished and it is not close enough to argue. {name} must go.",
    "{name} protests to the last, but the town has made up its mind.",
    "A path opens in the crowd. {name} walks it alone.",
    "The verdict falls on {name}. Right or wrong, it is done.",
    "The town turns its back on {name}. Whether it has cast out a wolf or a lamb, only time will tell.",
    "{name} is given one last look at the square, and then the gates close.",
    "There are no cheers. The town watches {name} go and hopes it has chosen well.",
    "The hands go up, and they go up against {name}.",
    "{name} says only: you will see. And then {name} is gone.",
    "Justice or a terrible mistake? The town will not know today. {name} is cast out.",
    "The crowd parts for {name}. Nobody meets their eye.",
    "It is settled. {name} will trouble this town no longer, if {name} ever did.",
    "{name} takes off their hat, sets it on the bench, and walks out of the town's story.",
    "The town has chosen its answer, and the answer is {name}.",
    "{name} looks from face to face for a friend, and finds none willing to speak.",
    "The vote is counted twice to be sure. Both times it says {name}.",
    "A murmur runs through the square as {name} is taken away. Some sound certain. Some do not.",
    "The gavel comes down. {name} is finished here.",
    "{name} is marched to the edge of town. The town tells itself it had no choice.",
    "The decision is made, and {name} pays for it.",
    "The town wanted someone to blame, and it has chosen {name}.",
    "{name} leaves with head held high. The town cannot tell whether that is innocence or nerve.",
    "Nobody speaks for {name} at the end. The square empties around them.",
    "The town has made its bet, and the stake was {name}.",
    "With a heavy heart or a clear conscience, the town sends {name} away."
  ];

  /* Read when the day ends with nobody voted out. */
  N.spared = [
    "The town cannot agree. Nobody is sent away today.",
    "The square empties without a verdict. Everyone goes home.",
    "No decision is reached. The town keeps all its people, for better or worse.",
    "Hands waver and fall. Today the town condemns no one.",
    "The day ends as it began, with every chair filled.",
    "The town stays its hand. Whether that is mercy or wisdom or folly, the night will tell.",
    "Nobody is cast out. The crowd drifts apart, unsatisfied.",
    "Doubt wins the day. No one is punished.",
    "The town decides that deciding nothing is safer than deciding wrong.",
    "The meeting breaks up with nothing settled and nobody blamed.",
    "No name is called. The town walks home together, glancing sideways.",
    "The gavel never falls. Today, everyone is spared.",
    "For all the shouting, the town does nothing. Perhaps that is the right thing to do.",
    "The day closes without a judgment. The town will sleep on it, if it sleeps at all.",
    "Nobody leaves the square in disgrace today.",
    "The town holds its nerve, or loses it. Either way, no one is sent away.",
    "The sun gets low and the town has still not chosen. So it chooses no one.",
    "All who came to the square this morning leave it this evening."
  ];

  /* Read when the game ends. */
  N.townWins = [
    "The town waited, and the night stayed quiet, and then the next one did too. It is over. The Mafia are gone, and the town had the sense to stop.",
    "No more knocks at midnight. No more empty chairs. The town held its nerve, and the town has won.",
    "The last of the Mafia is gone, and the town laid down its suspicions before they could do more harm. Peace returns.",
    "The town trusted itself at last, and it was right to. The Mafia are finished.",
    "Shutters open. Children play in the square again. The town has outlasted the people who meant to own it.",
    "It took courage to stop looking for enemies. The town found that courage, and found there were no enemies left.",
    "The bell rings out, not slow this time but fast and glad. The Mafia are gone. The town is free.",
    "The town chose peace on the right day. The long nightmare is over."
  ];

  N.townWinsOpen = [
    "The last of the Mafia has been found out. The town can sleep again.",
    "It is done. Every one of them is gone, and the town is its own again.",
    "The town has pulled out the rot, root and all. The Mafia are finished.",
    "The bell rings out fast and glad. The last of the Mafia has fallen.",
    "No more knocks at midnight. The town has won.",
    "The square fills with cheering. The Mafia thought the town would break. It did not."
  ];

  N.mafiaWins = [
    "The town looks around and understands, too late, that it is outnumbered. The Mafia step into the open. The town is theirs.",
    "There are no longer enough honest people left to stop them. The Mafia do not need to hide any more.",
    "The masks come off. The town has lost, and its new masters are smiling.",
    "One morning the town woke up and found it belonged to someone else. This is that morning.",
    "The Mafia never needed everyone. They only needed enough. Now they have it.",
    "The last honest voices are drowned out. The Mafia run this town now.",
    "It ends not with a fight but with a quiet word: we have the numbers. And they do.",
    "The town trusted the wrong people for one day too many. The Mafia have won."
  ];

  N.townLoses = [
    "The Mafia were already gone. The town did not know it, could not believe it, and turned on one of its own. There is nobody left to blame but itself.",
    "There were no more wolves. The town went on hunting anyway, and killed a lamb. Fear has won what the Mafia could not.",
    "The danger had passed, but suspicion had become a habit. An innocent has paid for it, and the town has ruined itself.",
    "The town beat the Mafia, and then it beat itself. The last one cast out had done nothing at all.",
    "Nobody was left to fear but each other, and that turned out to be enough. The town has thrown away its own victory.",
    "The quiet night was a gift, and the town did not trust it. An innocent is gone, and the town has lost.",
    "The Mafia are laughing somewhere, though none of them is left. The town finished their work for them.",
    "The enemy was already defeated. The town could not stop looking for one, and so it made one."
  ];

  /* Questions a player answers aloud before a night turn. They must be safe for any
     role to answer, and the first-night ones must work before anything has happened. */
  N.questionFirst = [
    "Who at this table would make the most convincing liar, and why?",
    "Who do you trust least before anything has even happened?",
    "If you had to pick one person to run this town, who would it be?",
    "Who here looks far too calm right now?",
    "Who would you least like to be alone with tonight?",
    "Name one person you would follow anywhere, and one you would not.",
    "Who is trying hardest not to be noticed?",
    "If the mafia were clever, who would they have chosen? Point at someone.",
    "Who looked at their role the longest?",
    "Who do you think is pleased with the role they were dealt?",
    "Whose face gave something away when the roles went round?",
    "Who at this table has fooled you before, in any game?",
    "Who would the town miss most if they were gone by morning?",
    "Who would you want as the doctor, and who would you never trust with it?",
    "Who is talking more than usual tonight? Who is talking less?",
    "If you were mafia, who would you get rid of first? Say why.",
    "Who here is the worst at keeping a secret?",
    "Who do you expect to accuse you first?",
    "Pick the two people here most likely to be working together.",
    "Who would you vote out right now, on instinct alone?"
  ];

  N.question = [
    "Who has been too quiet? Name them.",
    "Who changed their mind too easily today?",
    "Whose vote today surprised you?",
    "Who are you surest is innocent, and what would change your mind?",
    "If you die tonight, who should the town look at first?",
    "Who has been steering the talk? Is that a good thing?",
    "Who defended someone they had no reason to defend?",
    "Who accused first today, and did it feel honest?",
    "Name the person you would vote out tomorrow if nothing changes.",
    "Who has said the least that could ever be proved wrong?",
    "Who do you think the mafia are afraid of?",
    "Whose story has changed since the first night?",
    "Who is agreeing with everyone? Why might that be?",
    "Which two players have not disagreed once?",
    "Who seemed relieved when the vote was over?",
    "Who would gain most from the last death?",
    "Who have you been wrong about so far?",
    "Who is asking questions and never answering them?",
    "If you had to clear one person for the rest of the game, who?",
    "Who jumped onto an accusation a little too quickly?",
    "Who keeps bringing up the same name? Is it a lead or a distraction?",
    "Who do you think suspects you, and are they right to?",
    "What is the one thing someone said today that did not add up?",
    "Who would you want standing next to you at the final vote?",
    "Who has been lucky to survive this long?",
    "If the mafia chose tonight's victim to frame someone, who is being framed?",
    "Who has been watching instead of talking?",
    "Who made the best argument today? Did you believe it?",
    "Whose silence feels like fear, and whose feels like a plan?",
    "Tell the town one thing you noticed that nobody has mentioned.",
    "Who has voted with the crowd every time?",
    "Who are you protecting, even a little, and why?",
    "Who do you think is claiming to know more than they do?",
    "If you could ask one player one question and get the truth, who and what?",
    "Who looked away when the last name was read out?",
    "Who would you say is playing the same way they did last game?",
    "Who has the most to lose if the town gets tomorrow's vote right?",
    "Which living player has been accused least? Is that earned?",
    "Do you think there are still mafia among us? How many?",
    "Who should the town stop listening to?",
    "Who has been kind to you today, and do you trust it?",
    "Who would you save tonight if you could save only one?",
    "What did the town get wrong today?",
    "Who is hoping the rest of us keep arguing?",
    "Who will be dead by morning? Make your guess.",
    "Which of your own choices so far do you regret?",
    "Who has not yet been asked a hard question? Ask them one now.",
    "Who seems to know what happens at night a little too well?",
    "If you are wrong about your top suspect, who is next on your list?",
    "Whose turn with the device took longer than it should have?"
  ];

  root.MafiaNarratives = N;
  if (typeof module !== 'undefined' && module.exports) module.exports = N;
})(typeof window !== 'undefined' ? window : globalThis);
