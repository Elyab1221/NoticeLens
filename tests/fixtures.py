"""Generate local test documents. All examples are fictional."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from PIL import Image,ImageDraw,ImageFont

out=Path('test-results')
out.mkdir(exist_ok=True)
def pdf(name,pages,font='Helvetica'):
 c=canvas.Canvas(str(out/name))
 for lines in pages:
  c.setFont(font,15)
  for i,line in enumerate(lines): c.drawString(50,760-i*34,line)
  c.showPage()
 c.save()

lines=['University Scholarship Notice','Students must have a minimum GPA of 3.5.','Submit your transcript and a recommendation letter.','A personal statement is optional.','The application deadline is 15 March 2027.']
pdf('scholarship.pdf',[lines[:2],lines[2:]])
pdf('school.pdf',[['School Announcement','All grade 10 students must attend orientation.','The new term timetable will be shared in class.']])
pdf('unclear.pdf',[['University Admission Notice','Submit your application by 03/04/2027.','The interview date is to be confirmed.']])
pdf('admission.pdf',[['Bale University','Undergraduate Admission Notice','Applications open on 12 January 2028.','Applicants must be Ethiopian citizens.','Applicants must have a minimum GPA of 3.5.','Attach your school transcript.'],['The application deadline is 23 February 2028.','Application deadline: 25 February 2028.','Interview date to be confirmed.','Examination on 10 March 2028.','Applicants must not submit two forms.']])
pdf('long.pdf',[['School Application Form','Please bring your ID.']]*21)
pdfmetrics.registerFont(TTFont('Ethiopic','C:/Windows/Fonts/nyala.ttf'))
am=['የትምህርት ቤት ማስታወቂያ','ተማሪዎች መታወቂያ ይዘው ይምጡ።','እስከ መጋቢት 15 ቀን 2019 ዓ.ም ድረስ ይመዝገቡ።']
pdf('amharic.pdf',[am],'Ethiopic')
pdf('am-admission.pdf',[
 ['የትምህርት ዕድል ማስታወቂያ','አመልካቾች የኢትዮጵያ ዜጎች መሆን አለባቸው።',
  'አመልካቾች የ12ኛ ክፍል ተማሪዎች መሆን አለባቸው።',
  'አመልካቾች ቢያንስ 3.5 አማካይ ውጤት ሊኖራቸው ይገባል።'],
 ['የውጤት መግለጫዎን ያቅርቡ።','የማመልከቻ ቅጹን ይሙሉ።',
  'የማመልከቻ ቀነ ገደቡ 2028-02-23 ነው።']
],'Ethiopic')
pdf('provider.pdf',[['Example for research testing','University of Gondar','Read the Mastercard Foundation information page.']])
pdf('undated.pdf',[['School Announcement','Please bring your student ID.','There is no published date yet.']])
long_title='InternationalUndergraduateScholarshipApplicationNoticeForEngineeringAndAppliedSciences'
c=canvas.Canvas(str(out/'wide.pdf'),pagesize=(950,800))
c.setFont('Helvetica',15)
c.drawString(42,720,long_title)
c.drawString(42,665,'Submit your transcript.')
c.drawString(42,610,'The deadline is 16 February 2028.')
c.showPage();c.save()
blank=Image.new('RGB',(1550,680),'white')
blank.save(out/'blank.png')
for name,words,font in [('school.png',lines,'arial.ttf'),('amharic.jpg',am,'nyala.ttf')]:
 img=blank.copy()
 draw=ImageDraw.Draw(img)
 for i,line in enumerate(words):draw.text((70,60+100*i),line,'black',font=ImageFont.truetype('C:/Windows/Fonts/'+font,48))
 img.save(out/name)
c=canvas.Canvas(str(out/'scanned.pdf'),pagesize=(800,420))
c.drawImage(str(out/'school.png'),0,0,width=800,height=351)
c.showPage();c.save()
(out/'invalid.pdf').write_bytes(b'not a PDF')
(out/'broken.pdf').write_bytes(b'%PDF-1.7\ncorrupt')
(out/'empty.jpg').write_bytes(b'')

# Two-column scholarship exercise. Draw runs in alternating order and give the
# list items a hanging indent. There are no real applicant details here.
c=canvas.Canvas(str(out/'wrapped.pdf'),pagesize=(610,800))
c.setFont('Helvetica-Bold',18)
c.drawString(40,751,'Ethiopian Stem Scholarship 2027')
c.setFont('Helvetica',11)
for x,y,line in [
 (40,710,'The foundation offers a scholarship'),
 (330,710,'Application instructions'),
 (40,691,'of 5,000 ETB to outstanding Grade 11 and'),
 (330,689,'Apply online by March 15, 2027'),
 (40,673,'Grade 12 students across Ethiopia.'),
 (330,674,'(Megabit 6, 2019 E.C.).'),
 (40,640,'Eligibility'),
 (330,640,'Interviews will be held April 10, 2027.'),
 (40,620,'1. Minimum cumulative average of'),
 (56,601,'85% in Mathematics, Physics, and'),
 (56,583,'Chemistry'),
 (40,560,'2. Applicants must be Ethiopian citizens.'),
 (40,535,'2. Applicants must be Ethiopian citizens.'),
 (40,509,'3. Submit your transcript and a recom-'),
 (56,493,'mendation letter.'),
]: c.drawString(x,y,line)
c.showPage()
c.setFont('Helvetica',12)
c.drawString(40,740,'Application results')
c.drawString(40,713,'Students will be notified by email.')
c.showPage()
c.save()

# Multi-page fellowship with the same application and age day. Split an item
# and a URL as well as the instruction before its contact address.
c=canvas.Canvas(str(out/'edge-fellowship.pdf'), pagesize=(620,820))
for page, content in enumerate([
 ['Engineering Fellowship 2027', 'Sponsor: Community Foundation', '1. Program Summary:',
  'This 12-month fellowship funds university tuition, laptop equipment, and mentorship',
  'for high-achieving secondary graduates entering engineering or computer science.',
  '2. Key Timeline (Check Carefully):', 'Published: 12 January 2027.',
  'Orientation meeting: April 10, 2027.'],
 ['Page 2: Eligibility & Academic Requirements', 'Applicants must satisfy ALL of the following criteria:',
  '- Must be under 22 years old on August 10, 2027.',
  '- Minimum GPA of 3.5/4.0 or equivalent 88% national exam score.',
  '- Must reside in Ethiopia, Kenya, or Rwanda at the time of application.',
  'Required Application Packet:', '1. Certified academic transcripts.',
  '2. School ID or passport.',
  '3. One 600-word essay describing a local community',
  'problem you want to solve.', '4. Proof of household income (optional).'],
 ['Page 3: Final Deadline, Submission & Disclaimers',
  'Final Submission Deadline: August 10, 2027 at 11:59 PM EAT.',
  'Interview Dates: September 2, 2027 to September 5, 2027.', 'How to Submit:',
  'Upload all documents to https://eastafricainnovation.example.org/',
  'apply or email', "fellowship@eastafricainnovation.example.org with subject 'EAIF 2027 Application'.",
  'Late or incomplete submissions will be automatically disqualified.']
]):
 for i,line in enumerate(content):
  c.setFont('Helvetica-Bold' if not i else 'Helvetica', (15 if page==0 else 13) if not i else 11)
  c.drawString(55,780-i*20,line)
 c.showPage()
c.save()
photo=Image.new('RGB',(1480,820),'#fbfaf5')
draw=ImageDraw.Draw(photo)
for i,line in enumerate(['School Coding Grant 2027','Workshop Date: November 15, 2026',
                         'Open to Grade 11 students.', 'Bring your school ID.']):
 draw.text((75,75+110*i),line,'black',font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',46))
photo.save(out/'edge-past.png')
