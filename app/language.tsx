'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type WebsiteLanguage = 'hi' | 'en';

const translations: Record<string, string> = Object.fromEntries([
  ['अखिल भारतीय वैदिक धर्म संरक्षक समिति', 'Akhil Bharatiya Vaidik Dharm Sanrakshak Samiti'],
  ['अखिल भारतीय वैदिक', 'Akhil Bharatiya Vaidik'],
  ['धर्म संरक्षक समिति', 'Dharm Sanrakshak Samiti'],
  ['मुखपृष्ठ', 'Home'],
  ['हमारे बारे में', 'About Us'],
  ['उद्देश्य', 'Objectives'],
  ['संगठन संरचना', 'Organization'],
  ['सदस्य सूची', 'Members'],
  ['परियोजनाएँ', 'Projects'],
  ['समाचार व कार्यक्रम', 'News & Events'],
  ['संपर्क', 'Contact'],
  ['सदस्यता आवेदन करें', 'Apply for Membership'],
  ['सदस्यता के लिए आवेदन', 'Apply for Membership'],
  ['समिति का परिचय', 'About the Samiti'],
  ['समिति WhatsApp: +91 63980 25384', 'Samiti WhatsApp: +91 63980 25384'],
  ['YouTube वीडियो', 'YouTube videos'],
  ['वीडियो', 'Videos'],
  ['YouTube पर देखें', 'Watch on YouTube'],
  ['समिति द्वारा प्रकाशित वीडियो देखें। वीडियो Admin CMS से सत्यापित YouTube लिंक के साथ जोड़े जाते हैं।', 'Watch videos published by the Samiti. Videos are added through the Admin CMS using verified YouTube links.'],
  ['सदस्य लॉगिन', 'Member Login'],
  ['सत्यं वद। धर्मं चर।', 'Speak the truth. Follow dharma.'],
  ['“सत्यं वद। धर्मं चर। ॐ वेदो खिलो धर्ममूलम्।”', '“Speak the truth. Follow dharma. The Vedas are the root of dharma.”'],
  ['सत्यं वद · धर्मं चर', 'Speak the truth · follow dharma'],
  ['समिति की संगठनात्मक संरचना में ग्यारह स्तर हैं। अधिकृत इकाइयों और पदाधिकारियों का विवरण उपलब्ध होने पर ही प्रकाशित किया जाएगा।', 'The Samiti’s organizational structure has eleven levels. Details of authorized units and office bearers will be published when available.'],
  ['अखिल भारतीय वैदिक धर्म संरक्षक समिति वेद एवं भारतीय संस्कृति के संरक्षण, सामाजिक जागरूकता और जनकल्याण के उद्देश्यों के साथ कार्य करती है। समिति के बारे में विस्तृत तथा स्वीकृत जानकारी प्रकाशित होने पर इस परिचय को CMS से अपडेट किया जा सकता है।', 'Akhil Bharatiya Vaidik Dharm Sanrakshak Samiti works to preserve the Vedas and Indian culture, promote social awareness, and serve the public. This introduction can be updated through the CMS when more detailed, approved information about the Samiti is published.'],
  ['स्वीकृत सदस्य सूची देखें', 'View approved member directory'],
  ['नेविगेशन खोलें', 'Open navigation'],
  ['नेविगेशन बंद करें', 'Close navigation'],
  ['समिति से संपर्क', 'Contact the Samiti'],
  ['समिति को कॉल करें', 'Call the Samiti'],
  ['समिति का आधिकारिक लोगो', 'Official Samiti logo'],
  ['तंजावुर स्थित बृहदीश्वर मंदिर की स्थापत्य धरोहर', 'Architectural heritage of the Brihadisvara Temple in Thanjavur'],
  ['भारतीय स्थापत्य धरोहर', 'Indian architectural heritage'],
  ['सांस्कृतिक विरासत का प्रतिनिधि दृश्य · बृहदीश्वर मंदिर, तंजावुर।', 'Representative view of cultural heritage · Brihadisvara Temple, Thanjavur.'],
  ['ऋषिकेश में स्वयंसेवकों का समूह', 'A group of volunteers in Rishikesh'],
  ['स्वयंसेवा', 'Volunteering'],
  ['प्रतिनिधि दृश्य · ऋषिकेश में स्वयंसेवक; समिति का आधिकारिक कार्यक्रम नहीं।', 'Representative view · volunteers in Rishikesh; not an official Samiti event.'],
  ['तेलंगाना के पालमपेट स्थित रामप्पा मंदिर का दृश्य', 'View of the Ramappa Temple at Palampet, Telangana'],
  ['मंदिर स्थापत्य', 'Temple architecture'],
  ['सांस्कृतिक विरासत का प्रतिनिधि दृश्य · रामप्पा मंदिर, तेलंगाना।', 'Representative view of cultural heritage · Ramappa Temple, Telangana.'],
  ['· प्रदर्शन हेतु crop', '· Cropped for display'],
  ['· प्रदर्शन हेतु crop और overlay', '· Cropped and overlaid for display'],
  ['· crop और overlay लागू', '· Cropped and overlaid for display'],
  ['११', '11'],
  ['“सत्यं वद। धर्मं चर।”', '“Speak the truth. Follow dharma.”'],
  ['समाज के साथ सेवा', 'Service to society'],
  ['परंपरा का सम्मान,', 'Honouring tradition,'],
  ['वेद एवं भारतीय संस्कृति के संरक्षण, सामाजिक जागरूकता और जनकल्याण के उद्देश्य से समर्पित।', 'Dedicated to preserving the Vedas and Indian culture, raising social awareness, and serving the public.'],
  ['समिति का परिचय', 'About the Samiti'],
  ['संस्कृति', 'Culture'],
  ['जनसेवा', 'Public service'],
  ['सदस्यता के लिए आवेदन', 'Apply for membership'],
  ['नागरिक जागरूकता · समिति का राष्ट्रीय संदेश', 'Civic awareness · A national message from the Samiti'],
  ['समयबद्ध न्याय —', 'Timely justice —'],
  ['सशक्त राष्ट्र, सुरक्षित समाज', 'A stronger nation, a safer society'],
  ['न्यायपालिका, शासन और जनता के सामूहिक सहयोग से समयबद्ध न्याय की दिशा में राष्ट्रीय संकल्प।', 'A national commitment to timely justice through the shared efforts of the judiciary, government, and people.'],
  ['समिति का परिचय', 'About the Samiti'],
  ['परंपरा से प्रेरित,', 'Inspired by tradition,'],
  ['समाज के लिए प्रतिबद्ध', 'Committed to society'],
  ['अखिल भारतीय वैदिक धर्म संरक्षक समिति वेद एवं भारतीय संस्कृति के संरक्षण, सामाजिक जागरूकता और जनकल्याण के उद्देश्यों के साथ कार्य करती है।', 'Akhil Bharatiya Vaidik Dharm Sanrakshak Samiti works to preserve the Vedas and Indian culture, promote social awareness, and serve the public.'],
  ['हमारे बारे में पढ़ें', 'Read about us'],
  ['हमारी दिशा', 'Our direction'],
  ['उद्देश्य और', 'Objectives and'],
  ['प्रतिबद्धताएँ', 'commitments'],
  ['सभी उद्देश्य', 'All objectives'],
  ['उद्देश्य', 'Objectives'],
  ['वेद एवं भारतीय संस्कृति का संरक्षण और अध्ययन', 'Preservation and study of the Vedas and Indian culture'],
  ['धर्म एवं सामाजिक जागरूकता को प्रोत्साहित करना', 'Promoting dharma and social awareness'],
  ['जनकल्याण, नागरिक सहायता और सामाजिक सेवा कार्यक्रम', 'Public welfare, citizen support, and social service programmes'],
  ['जनकल्याण, नागरिक सहायता और सामाजिक सेवा कार्यक्रमों का आयोजन', 'Organizing public welfare, citizen support, and social service programmes'],
  ['शिक्षा, सामाजिक सुरक्षा और जनहित के विषयों पर जागरूकता', 'Awareness of education, social security, and public-interest issues'],
  ['सामाजिक सद्भाव, शांति और विश्वास को बढ़ावा देना', 'Promoting social harmony, peace, and trust'],
  ['स्थानीय स्तर पर सेवा कार्यों का समन्वय', 'Coordinating service activities at the local level'],
  ['संगठनात्मक व्यवस्था', 'Organizational structure'],
  ['स्थानीय जुड़ाव से', 'From local engagement'],
  ['व्यापक समन्वय तक', 'to wider coordination'],
  ['संरचना देखें', 'View structure'],
  ['संगठनात्मक स्तर', 'organizational levels'],
  ['राष्ट्रीय · राज्य · मंडल · जिला · तहसील · ब्लॉक · ग्राम एवं नगर इकाइयाँ', 'National · State · Division · District · Tehsil · Block · Village and city units'],
  ['कार्य और सहभागिता', 'Work and participation'],
  ['समाज के साथ', 'With society'],
  ['सार्थक जुड़ाव', 'Meaningful engagement'],
  ['कार्य क्षेत्र', 'Areas of work'],
  ['जागरूकता', 'Awareness'],
  ['धर्म, शिक्षा और जनहित के विषयों पर जागरूकता को प्रोत्साहित करना।', 'Promoting awareness of dharma, education, and public-interest issues.'],
  ['सामाजिक सेवा', 'Social service'],
  ['जनकल्याण और नागरिक सहायता से जुड़े सेवा प्रयासों का समन्वय।', 'Coordinating service efforts for public welfare and citizen support.'],
  ['सांस्कृतिक संरक्षण', 'Cultural preservation'],
  ['वेद एवं भारतीय संस्कृति के अध्ययन और संरक्षण के उद्देश्य को आगे बढ़ाना।', 'Advancing the study and preservation of the Vedas and Indian culture.'],
  ['भारत की संस्कृति और सेवा', 'Indian culture and service'],
  ['प्रतिनिधि', 'Representative'],
  ['दृश्य', 'images'],
  ['नीचे दी गई Wikimedia Commons तस्वीरें सांस्कृतिक धरोहर और स्वयंसेवा के उदाहरण हैं; ये समिति के अपने कार्यक्रमों की तस्वीरें नहीं हैं।', 'The Wikimedia Commons photos below illustrate cultural heritage and volunteering; they are not photos of the Samiti’s own events.'],
  ['जनकल्याण', 'Public welfare'],
  ['प्रकाशित', 'Published'],
  ['परियोजनाएँ', 'Projects'],
  ['सभी परियोजनाएँ', 'All projects'],
  ['समिति नेतृत्व', 'Samiti leadership'],
  ['प्रबंधन', 'Management'],
  ['टीम', 'team'],
  ['पूरी टीम', 'Meet the team'],
  ['समिति से जुड़ी जानकारी', 'Samiti updates'],
  ['समाचार और', 'News and'],
  ['आगामी कार्यक्रम', 'upcoming events'],
  ['सभी अपडेट', 'All updates'],
  ['गतिविधियों की झलक', 'A glimpse of activities'],
  ['फोटो', 'Photo'],
  ['गैलरी', 'gallery'],
  ['गैलरी खोलें', 'Open gallery'],
  ['आधिकारिक फोटो एल्बम की प्रतीक्षा', 'Official photo albums will appear here'],
  ['प्रामाणिक गतिविधि तस्वीरें Admin CMS से प्रकाशित होने पर इस स्थान पर दिखेंगी।', 'Verified activity photos will appear here when published through the Admin CMS.'],
  ['गैलरी देखें', 'View gallery'],
  ['समिति से जुड़ें', 'Join the Samiti'],
  ['सहभागिता की शुरुआत', 'Begin participating'],
  ['सदस्यता आवेदन से', 'with a membership application'],
  ['आवेदन समिति की समीक्षा के लिए जमा होगा। स्वीकृति और आगे की प्रक्रिया की जानकारी समिति द्वारा दी जाएगी।', 'Applications are submitted for review by the Samiti. The Samiti will share the decision and next steps.'],
  ['आवेदन करें', 'Apply'],
  ['संपर्क करें', 'Contact us'],
  ['ऑनलाइन दान/भुगतान सुविधा सक्रिय नहीं है।', 'Online donations and payments are not available.'],
  ['समिति', 'The Samiti'],
  ['परिचय', 'About'],
  ['प्रबंधन टीम', 'Leadership team'],
  ['गतिविधियाँ', 'Activities'],
  ['समाज सेवा', 'Social service'],
  ['फोटो गैलरी', 'Photo gallery'],
  ['नागरिक जागरूकता', 'Civic awareness'],
  ['समयबद्ध न्याय', 'Timely justice'],
  ['सदस्यता आवेदन', 'Membership application'],
  ['सहयोग जानकारी', 'Support information'],
  ['संपर्क करें', 'Contact us'],
  ['कॉल करें', 'Call'],
  ['वेद एवं भारतीय संस्कृति का संरक्षण', 'Preserving the Vedas and Indian culture'],
  ['जनकल्याण और सामाजिक सेवा के उद्देश्य से।', 'For public welfare and social service.'],
  ['यह वेबसाइट केवल समिति द्वारा CMS में प्रकाशित और उपलब्ध जानकारी प्रदर्शित करती है।', 'This website displays information published and made available by the Samiti through its CMS.'],
  ['रिपोर्ट एवं पारदर्शिता', 'Reports and transparency'],
  ['वार्षिक रिपोर्ट एवं लेखा-परीक्षण', 'Annual reports and audits'],
  ['हमारे बारे में', 'About Us'],
  ['समिति का परिचय', 'About the Samiti'],
  ['संगठन', 'Organization'],
  ['हमारी दिशा', 'Our direction'],
  ['समिति के उद्देश्य', 'Samiti objectives'],
  ['मिशन एवं विजन', 'Mission and vision'],
  ['समाज सेवा और कल्याण', 'Social service and welfare'],
  ['समिति की गतिविधियाँ', 'Samiti activities'],
  ['सदस्यता की जानकारी', 'Membership information'],
  ['सदस्यता के लिए आवेदन', 'Membership application'],
  ['समाचार और कार्यक्रम', 'News and events'],
  ['सूचनाएँ और घोषणाएँ', 'Notices and announcements'],
  ['कार्यक्रम और आयोजन', 'Events and programmes'],
  ['सम्मान एवं उपलब्धियाँ', 'Honours and achievements'],
  ['सहयोग के बारे में पूछें', 'Ask about supporting the Samiti'],
  ['समिति से संपर्क करें', 'Contact the Samiti'],
  ['आवेदन सुरक्षित रूप से जमा हुआ', 'Application submitted securely'],
  ['समिति की अधिकृत टीम आवेदन की जाँच करेगी। स्वीकृति से पहले कोई सदस्यता संख्या, सदस्य ID या QR ID जारी नहीं होगी।', 'The Samiti’s authorized team will review the application. No membership number, member ID, or QR ID is issued before approval.'],
  ['आवेदन संदर्भ संख्या', 'Application reference number'],
  ['नया आवेदन भरें', 'Submit another application'],
  ['सदस्यता आवेदन', 'Membership application'],
  ['समिति से जुड़ने के लिए', 'Apply to join the Samiti'],
  ['आवेदन करें', 'Apply'],
  ['कृपया सही जानकारी दें। आवेदन पहले लंबित स्थिति में दर्ज होगा और समिति द्वारा समीक्षा के बाद ही सदस्यता का निर्णय होगा।', 'Please provide accurate information. The application will be recorded as pending; membership is decided only after review by the Samiti.'],
  ['व्यक्तिगत जानकारी', 'Personal information'],
  ['संपर्क और पता', 'Contact and address'],
  ['संगठन संबंधी जानकारी', 'Organization details'],
  ['पासपोर्ट आकार की फोटो', 'Passport-size photo'],
  ['आवश्यक', 'Required'],
  ['पूरा नाम *', 'Full name *'],
  ['पूरा नाम', 'Full name'],
  ['पिता / माता / जीवनसाथी का नाम *', 'Father’s / mother’s / spouse’s name *'],
  ['जन्म तिथि *', 'Date of birth *'],
  ['लिंग (वैकल्पिक)', 'Gender (optional)'],
  ['चुनें', 'Select'],
  ['पुरुष', 'Male'],
  ['महिला', 'Female'],
  ['अन्य', 'Other'],
  ['बताना नहीं चाहते', 'Prefer not to say'],
  ['व्यवसाय', 'Occupation'],
  ['शिक्षा', 'Education'],
  ['मोबाइल नंबर *', 'Mobile number *'],
  ['ईमेल पता *', 'Email address *'],
  ['पता पंक्ति 1 *', 'Address line 1 *'],
  ['पता पंक्ति 2', 'Address line 2'],
  ['राज्य *', 'State *'],
  ['जिला *', 'District *'],
  ['तहसील', 'Tehsil'],
  ['ब्लॉक / स्थानीय क्षेत्र', 'Block / local area'],
  ['पिन कोड *', 'PIN code *'],
  ['इच्छित संगठन इकाई', 'Preferred organizational unit'],
  ['समिति द्वारा निर्धारित हो', 'To be assigned by the Samiti'],
  ['इकाई न चुनने पर आवेदन केंद्रीय समीक्षा के लिए जाएगा।', 'If no unit is selected, the application will go for central review.'],
  ['संदर्भ देने वाले व्यक्ति का नाम', 'Referrer’s name'],
  ['आवेदक किसके माध्यम से समिति में आए हैं? (संदर्भ देने वाले का नाम)', 'Who referred the applicant to the Samiti? (Referrer’s name)'],
  ['पूरा नाम लिखें (वैकल्पिक)', 'Enter the full name (optional)'],
  ['संदर्भ देने वाले की सदस्यता संख्या', 'Referrer’s membership number'],
  ['आप समिति से क्यों जुड़ना चाहते हैं?', 'Why would you like to join the Samiti?'],
  ['अपना संक्षिप्त परिचय या उद्देश्य लिखें', 'Briefly describe yourself or your purpose'],
  ['साफ़, हाल की पासपोर्ट आकार की फोटो चुनें। केवल JPG या PNG, अधिकतम 4 MB। फोटो निजी storage में सुरक्षित रहेगी।', 'Choose a clear, recent passport-size photo. JPG or PNG only, up to 4 MB. The photo will be stored privately.'],
  ['फोटो चुनें', 'Choose photo'],
  ['फोटो बदलें', 'Change photo'],
  ['फोटो हटाएँ', 'Remove photo'],
  ['फोटो का preview यहाँ दिखेगा', 'Photo preview will appear here'],
  ['फोटो JPG या PNG फ़ॉर्मेट में चुनें।', 'Choose a JPG or PNG photo.'],
  ['फोटो का आकार 4 MB से कम होना चाहिए।', 'The photo must be smaller than 4 MB.'],
  ['मैं पुष्टि करता/करती हूँ कि आवेदन में दी गई जानकारी मेरी जानकारी के अनुसार सही है और समिति इसे सदस्यता समीक्षा के लिए उपयोग कर सकती है। *', 'I confirm that the information in this application is accurate to the best of my knowledge and may be used by the Samiti for membership review. *'],
  ['अंतिम स्वीकृति के बाद मेरा नाम, पद और संगठन इकाई वेबसाइट की सार्वजनिक सदस्य सूची में दिखाए जा सकते हैं। *', 'After final approval, my name, designation, and organizational unit may appear in the public members directory. *'],
  ['मेरी फोटो भी सार्वजनिक सदस्य सूची में दिखाने की सहमति है। (वैकल्पिक)', 'I consent to showing my photo in the public members directory. (Optional)'],
  ['लंबित आवेदन सार्वजनिक नहीं होंगे। सदस्यता संख्या केवल अंतिम स्वीकृति पर जारी होगी, जब तक समिति द्वारा पहले से दी गई संख्या दर्ज न हो। फोटो सार्वजनिक करना वैकल्पिक है और सार्वजनिक सूची की सहमति बाद में समिति से वापस ली जा सकती है।', 'Pending applications are not public. A membership number is issued only after final approval unless the Samiti has already assigned one. Making the photo public is optional, and directory consent may later be withdrawn through the Samiti.'],
  ['सदस्यता आवेदन करें', 'Submit membership application'],
  ['आवेदन सुरक्षित रूप से जमा हो रहा है…', 'Submitting application securely…'],
  ['आवेदन के साथ पासपोर्ट आकार की फोटो लगाना आवश्यक है।', 'A passport-size photo is required with the application.'],
  ['आपका आवेदन सुरक्षित है। वेबसाइट की सदस्य सूची की सहमति अभी दर्ज नहीं हुई; समिति इसे निजी रखेगी और schema update के बाद जाँचेगी।', 'Your application is secure. Consent for the public directory has not been recorded; the Samiti will keep it private and review it after the schema update.'],
  ['समिति की गतिविधियों या सदस्यता के बारे में पूछताछ करें।', 'Ask about the Samiti’s activities or membership.'],
  ['राष्ट्रीय संदेश · नागरिक जागरूकता', 'National message · civic awareness'],
  ['समिति का परिचय', 'About the Samiti'],
  ['दृष्टि और ध्येय', 'Vision and mission'],
  ['समिति की संरचना ग्यारह संगठनात्मक स्तरों पर आधारित है। अधिकृत इकाइयाँ और पदाधिकारी उपलब्ध होने पर ही यहाँ प्रदर्शित होंगे।', 'The Samiti has an eleven-level organizational structure. Authorized units and office bearers will be shown here when available.'],
  ['समिति के उपलब्ध परिचय और वेबसाइट सामग्री में दिए गए उद्देश्यों का संकलन।', 'A summary of objectives stated in the Samiti’s available profile and website content.'],
  ['सामाजिक जागरूकता, नागरिक सहायता और जनकल्याण समिति के घोषित कार्यक्षेत्र हैं। विशिष्ट गतिविधियों की जानकारी Admin CMS में प्रकाशित होने पर दिखाई जाएगी।', 'Social awareness, citizen support, and public welfare are declared areas of work. Details of specific activities will appear when published through the Admin CMS.'],
  ['प्रकाशित परियोजनाओं, कार्यक्रमों और समाचारों के माध्यम से समिति की उपलब्ध गतिविधियाँ देखें।', 'Explore the Samiti’s activities through published projects, events, and news.'],
  ['इच्छुक व्यक्ति आवेदन जमा कर सकते हैं। आवेदन समिति द्वारा समीक्षा के लिए भेजा जाता है; स्वीकृति से पहले कोई सदस्यता संख्या या खाता नहीं बनता।', 'Interested people may submit an application for review by the Samiti. No membership number or account is created before approval.'],
  ['अपनी जानकारी और पासपोर्ट आकार की फोटो के साथ आवेदन जमा करें। समिति की समीक्षा और स्वीकृति से पहले कोई सदस्यता संख्या या खाता नहीं बनता।', 'Submit your details and a passport-size photo. No membership number or account is created before the Samiti reviews and approves the application.'],
  ['केवल Admin CMS में प्रकाशित अधिकृत पदाधिकारी यहाँ दिखेंगे।', 'Only authorized office bearers published through the Admin CMS will appear here.'],
  ['समिति की प्रकाशित परियोजनाएँ और उनके सत्यापित विवरण।', 'Published projects of the Samiti and their verified details.'],
  ['समिति द्वारा प्रकाशित समाचार, घोषणाएँ और आगामी कार्यक्रम। कार्यक्रमों का विवरण उपलब्ध होने पर नीचे प्रदर्शित होगा।', 'News, announcements, and upcoming events published by the Samiti. Event details will appear below when available.'],
  ['समिति द्वारा प्रकाशित आधिकारिक सूचनाएँ और घोषणाएँ।', 'Official notices and announcements published by the Samiti.'],
  ['समिति द्वारा प्रकाशित कार्यक्रम। तारीख और स्थान तभी दिखेंगे जब वे CMS में दिए गए हों।', 'Events published by the Samiti. Dates and locations appear when provided in the CMS.'],
  ['समिति द्वारा प्रकाशित फोटो एल्बम और गतिविधियों की तस्वीरें देखें।', 'Browse photo albums and activity photos published by the Samiti.'],
  ['अधिकृत प्रशासक द्वारा प्रकाशित रिपोर्ट और दस्तावेज़।', 'Reports and documents published by an authorized administrator.'],
  ['केवल CMS में प्रकाशित और सत्यापित अभिलेख प्रदर्शित किए जाते हैं।', 'Only records published and verified in the CMS are displayed.'],
  ['ऑनलाइन भुगतान सुविधा सक्रिय नहीं है। सत्यापित भुगतान और अनुपालन व्यवस्था उपलब्ध होने तक इस वेबसाइट पर दान स्वीकार नहीं किया जाता।', 'Online payments are not available. Donations are not accepted through this website until verified payment and compliance arrangements are in place.'],
  ['संदेश भेजें; वह समिति के संपर्क प्रबंधन प्रणाली में दर्ज होगा।', 'Send a message; it will be recorded in the Samiti’s contact management system.'],
  ['प्रतिनिधि तस्वीर (समिति का कार्यक्रम नहीं):', 'Representative image (not a Samiti event):'],
  ['प्रतिनिधि छवि', 'Representative image'],
  ['प्रदर्शन हेतु crop और overlay लागू', 'Cropped and overlaid for display'],
  ['अभी कोई विशिष्ट परियोजना प्रकाशित नहीं है। नीचे समिति के घोषित कार्यक्षेत्रों का परिचय है; इन्हें पूरी हो चुकी परियोजनाओं या उपलब्धियों के रूप में प्रस्तुत नहीं किया जा रहा।', 'No specific project has been published yet. The areas below describe the Samiti’s declared work and are not presented as completed projects or achievements.'],
  ['समिति के घोषित कार्यक्षेत्र', 'The Samiti’s declared areas of work'],
  ['यह परिचय समिति के मौजूदा उद्देश्य-विवरण पर आधारित है। किसी वास्तविक परियोजना का नाम, स्थान, तारीख और परिणाम अधिकृत जानकारी उपलब्ध होने पर ही जोड़ा जाएगा।', 'This overview is based on the Samiti’s current statement of objectives. A real project’s name, location, date, and results will be added only when authorized information is available.'],
  ['वेद एवं भारतीय संस्कृति', 'The Vedas and Indian culture'],
  ['समिति के घोषित उद्देश्यों में भारतीय संस्कृति का संरक्षण और अध्ययन शामिल है।', 'The Samiti’s declared objectives include preserving and studying Indian culture.'],
  ['जागरूकता और शिक्षा', 'Awareness and education'],
  ['धर्म, शिक्षा और जनहित के विषयों पर सामाजिक जागरूकता को प्रोत्साहित करना।', 'Promoting social awareness of dharma, education, and public-interest matters.'],
  ['जनकल्याण और नागरिक सहायता', 'Public welfare and citizen support'],
  ['जनकल्याण, नागरिक सहायता और सामाजिक सेवा के प्रयासों का समन्वय।', 'Coordinating public welfare, citizen support, and social service efforts.'],
  ['समिति की गतिविधियों या सदस्यता के बारे में पूछताछ करें।', 'Ask about the Samiti’s activities or membership.'],
  ['संपर्क करें', 'Contact us'],
  ['समिति की अपनी फोटो एल्बम अभी प्रकाशित नहीं हैं। नीचे की तस्वीरें सांस्कृतिक धरोहर और स्वयंसेवा के प्रतिनिधि उदाहरण हैं; वे समिति के कार्यक्रमों की तस्वीरें नहीं हैं।', 'The Samiti’s own photo albums have not been published yet. Photos below are representative examples of cultural heritage and volunteering, not Samiti events.'],
  ['खुले लाइसेंस वाली ये तस्वीरें केवल दृश्य संदर्भ देती हैं। समिति की अपनी गतिविधियों की तस्वीरें अधिकृत फोटो एल्बम में अलग से प्रकाशित होंगी।', 'These openly licensed images provide visual context only. Photos of the Samiti’s own activities will be published separately in authorized albums.'],
  ['प्रकाशित समाचार', 'Published news'],
  ['अभी कोई समाचार प्रकाशित नहीं है। नई आधिकारिक जानकारी उपलब्ध होने पर यहीं दिखाई देगी।', 'No news has been published yet. New official information will appear here when available.'],
  ['आगामी कार्यक्रम', 'Upcoming events'],
  ['अभी किसी आगामी कार्यक्रम की सूचना प्रकाशित नहीं है। कार्यक्रम घोषित होने पर तारीख, स्थान और विवरण यहीं दिखेंगे।', 'No upcoming event has been announced yet. Dates, locations, and details will appear here when an event is announced.'],
  ['समिति के घोषित उद्देश्य', 'The Samiti’s declared objectives'],
  ['समाचार और कार्यक्रमों के साथ समिति के घोषित कार्यक्षेत्र का परिचय। तस्वीरें केवल प्रतिनिधि उदाहरण हैं, समिति की गतिविधियों का दावा नहीं।', 'An overview of the Samiti’s declared work alongside its news and events. Photos are representative examples, not claims about Samiti activities.'],
  ['भुगतान सुविधा सक्रिय नहीं है', 'Payments are not available'],
  ['बैंक विवरण या भुगतान निर्देश इस project में verified public configuration के रूप में उपलब्ध नहीं हैं। किसी भुगतान को इस वेबसाइट से न भेजें। सामान्य पूछताछ के लिए संपर्क फ़ॉर्म का उपयोग करें।', 'Verified public bank details or payment instructions are not configured for this project. Do not send a payment through this website. Use the contact form for general inquiries.'],
  ['समिति की गतिविधियों या सदस्यता के बारे में पूछताछ करें।', 'Ask about the Samiti’s activities or membership.'],
  ['आपका संदेश समिति को भेज दिया गया है।', 'Your message has been sent to the Samiti.'],
  ['आवेदन जमा नहीं हो सका।', 'The application could not be submitted.'],
  ['सेवा उपलब्ध नहीं है। कृपया बाद में प्रयास करें।', 'The service is unavailable. Please try again later.'],
  ['पूरा नाम *', 'Full name *'],
  ['मोबाइल नंबर *', 'Mobile number *'],
  ['ईमेल', 'Email'],
  ['विषय *', 'Subject *'],
  ['संदेश', 'Message'],
  ['संदेश भेजें', 'Send message'],
  ['भेजा जा रहा है…', 'Sending…'],
  ['न्याय किसी लोकतांत्रिक राष्ट्र की आत्मा, संविधान की प्रतिष्ठा और सभ्य समाज की पहचान है। समय पर, निष्पक्ष और सुलभ न्याय से सामाजिक विश्वास मजबूत होता है, नागरिक अधिकार सुरक्षित रहते हैं तथा शासन और प्रशासन के प्रति जनविश्वास बढ़ता है।', 'Justice is the soul of a democratic nation, the dignity of its Constitution, and a mark of a civilized society. Timely, fair, and accessible justice strengthens social trust, protects citizens’ rights, and builds confidence in government and administration.'],
  ['भारतीय संविधान प्रत्येक नागरिक को समानता, स्वतंत्रता और न्यायपूर्ण जीवन का अधिकार देता है। न्याय तभी सार्थक है जब पीड़ित व्यक्ति को उचित समय पर न्याय मिले। वर्षों तक मुकदमों का लंबित रहना, तारीख पर तारीख, अनावश्यक विलंब तथा आर्थिक और मानसिक परेशानियाँ आम नागरिक के लिए गंभीर चुनौती हैं।', 'The Constitution of India gives every citizen the right to equality, liberty, and a life with justice. Justice is meaningful only when a person who has suffered receives it in a reasonable time. Years of pending cases, repeated adjournments, unnecessary delay, and financial and mental strain are serious challenges for ordinary people.'],
  ['अखिल भारतीय वैदिक धर्म संरक्षक समिति का मानना है कि अनावश्यक विलंब कम करना और देश की जनता को अधिकतम तीन महीने के भीतर न्याय उपलब्ध कराने की दिशा में प्रभावी व्यवस्था विकसित करना राष्ट्रीय प्राथमिकता होनी चाहिए।', 'Akhil Bharatiya Vaidik Dharm Sanrakshak Samiti believes that reducing unnecessary delay and developing effective arrangements to provide justice to people within a maximum of three months should be a national priority.'],
  ['न्याय और नागरिक कर्तव्यों का', 'Justice and civic duties:'],
  ['संवैधानिक आधार', 'constitutional foundation'],
  ['संविधान के ये प्रावधान न्यायपूर्ण व्यवस्था, नागरिक अधिकारों और सामाजिक उत्तरदायित्व का मार्ग प्रशस्त करते हैं।', 'These constitutional provisions support a fair system, citizens’ rights, and social responsibility.'],
  ['कानून के समक्ष समानता', 'Equality before the law'],
  ['प्रत्येक नागरिक को कानून के समक्ष समानता और कानूनों के समान संरक्षण का अधिकार है। न्याय व्यवस्था में जाति, धर्म, भाषा, आर्थिक स्थिति या सामाजिक प्रभाव के आधार पर भेदभाव नहीं होना चाहिए।', 'Every citizen has the right to equality before the law and equal protection of the laws. The justice system should not discriminate on the basis of caste, religion, language, economic status, or social influence.'],
  ['जीवन और व्यक्तिगत स्वतंत्रता', 'Life and personal liberty'],
  ['न्यायपूर्ण एवं निष्पक्ष प्रक्रिया जीवन और व्यक्तिगत स्वतंत्रता के अधिकार का महत्वपूर्ण हिस्सा है। न्याय में अत्यधिक विलंब व्यक्ति के जीवन, सम्मान और स्वतंत्रता को प्रभावित कर सकता है।', 'A fair and impartial procedure is an important part of the right to life and personal liberty. Excessive delay in justice can affect a person’s life, dignity, and freedom.'],
  ['समान न्याय और निःशुल्क विधिक सहायता', 'Equal justice and free legal aid'],
  ['राज्य का दायित्व है कि आर्थिक अथवा अन्य अक्षमता के कारण कोई नागरिक न्याय से वंचित न रहे तथा समान अवसर और निःशुल्क विधिक सहायता उपलब्ध हो।', 'The State must ensure that no citizen is denied justice because of economic or other disadvantage, and that equal opportunity and free legal aid are available.'],
  ['न्यायपालिका और कार्यपालिका का पृथक्करण', 'Separation of judiciary and executive'],
  ['राज्य की लोक सेवाओं में न्यायपालिका को कार्यपालिका से अलग रखने का निर्देश न्यायिक स्वतंत्रता और निष्पक्षता के लिए महत्वपूर्ण है।', 'The directive to separate the judiciary from the executive in the public services of the State is important for judicial independence and impartiality.'],
  ['नागरिकों के मौलिक कर्तव्य', 'Fundamental duties of citizens'],
  ['संविधान का सम्मान, सद्भाव और भाईचारा, वैज्ञानिक दृष्टिकोण तथा सामूहिक गतिविधियों में उत्कृष्टता की दिशा में प्रयास नागरिक कर्तव्यों का हिस्सा हैं। नागरिक सत्य, ईमानदारी, सामाजिक सद्भाव और विधि के शासन को मजबूत करने में सहयोग दें।', 'Respect for the Constitution, harmony and fraternity, scientific temper, and striving for excellence in collective activities are among citizens’ duties. Citizens should help strengthen truth, integrity, social harmony, and the rule of law.'],
  ['सर्वोच्च न्यायालय द्वारा घोषित विधि', 'Law declared by the Supreme Court'],
  ['सर्वोच्च न्यायालय द्वारा घोषित विधि भारत के सभी न्यायालयों पर बाध्यकारी होती है और देश में विधिक एकरूपता तथा न्यायिक अनुशासन का आधार है।', 'The law declared by the Supreme Court is binding on all courts in India and supports legal consistency and judicial discipline throughout the country.'],
  ['सर्वोच्च न्यायालय की सहायता', 'Aid to the Supreme Court'],
  ['भारत के सभी सिविल और न्यायिक प्राधिकारी सर्वोच्च न्यायालय की सहायता में कार्य करेंगे। यह संस्थागत सहयोग का संवैधानिक प्रावधान है।', 'All civil and judicial authorities in India shall act in aid of the Supreme Court. This constitutional provision supports institutional cooperation.'],
  ['न्याय केवल न्यायालय की जिम्मेदारी नहीं', 'Justice is not the responsibility of courts alone'],
  ['न्यायपालिका, शासन, प्रशासन, पुलिस, अधिवक्ता, गवाह और आम जनता—सभी की भूमिका महत्वपूर्ण है। नागरिक इन कामों में सहयोग करें:', 'The judiciary, government, administration, police, lawyers, witnesses, and the public all have an important role. Citizens can help by:'],
  ['जनता का सकारात्मक सहयोग न्याय व्यवस्था को अधिक पारदर्शी, उत्तरदायी और प्रभावी बनाने में सहायक हो सकता है।', 'Positive public participation can help make the justice system more transparent, accountable, and effective.'],
  ['देश की जनता को तीन महीने में न्याय मिले', 'People should receive justice within three months'],
  ['सामान्य नागरिक को अपने अधिकारों की रक्षा के लिए वर्षों तक न्यायालयों के चक्कर न लगाने पड़ें। समिति ऐसी समयबद्ध व्यवस्था की मांग करती है जिसमें:', 'Ordinary citizens should not have to spend years in court to protect their rights. The Samiti calls for a time-bound system in which:'],
  ['प्रस्ताव का दायरा', 'Scope of the proposal'],
  ['तीन महीने की मांग एक नीतिगत एवं प्रशासनिक सुधार का प्रस्ताव है, वर्तमान संविधान में निर्धारित सार्वभौमिक कानूनी समय-सीमा नहीं। न्याय की गुणवत्ता, निष्पक्ष सुनवाई और प्राकृतिक न्याय के सिद्धांतों से समझौता किए बिना समयबद्ध निस्तारण सुनिश्चित किया जाना चाहिए।', 'The three-month target is a proposal for policy and administrative reform, not a universal legal deadline established by the Constitution. Cases should be resolved in a timely manner without compromising the quality of justice, fair hearings, or natural justice.'],
  ['समयबद्ध न्याय से समाज को', 'How timely justice benefits society'],
  ['लाभ', 'Benefits'],
  ['शीघ्र और निष्पक्ष प्रक्रिया कानून के प्रति विश्वास बढ़ाने और नागरिकों की कठिनाइयाँ कम करने में सहायक हो सकती है।', 'Prompt and fair processes can increase trust in the law and reduce hardship for citizens.'],
  ['सरकार, न्यायपालिका और जनता से', 'A respectful appeal to government, judiciary, and people'],
  ['विनम्र आग्रह', 'Respectful appeal'],
  ['समिति देश के माननीय राष्ट्रपति, प्रधानमंत्री, भारत के मुख्य न्यायाधीश, केंद्र एवं राज्य सरकारों, विधि आयोग, न्यायिक संस्थाओं तथा संबंधित प्राधिकारियों से आग्रह करती है कि न्यायिक सुधारों को राष्ट्रीय प्राथमिकता दें। संवैधानिक मर्यादाओं और न्यायिक स्वतंत्रता का सम्मान करते हुए ऐसी प्रभावी व्यवस्था बने जिससे सामान्य नागरिक को अधिकतम तीन महीने में न्याय दिलाने का व्यावहारिक लक्ष्य स्थापित हो सके।', 'The Samiti respectfully urges the Hon’ble President, Prime Minister, Chief Justice of India, Union and State Governments, Law Commission, judicial institutions, and relevant authorities to make judicial reform a national priority. Respecting constitutional limits and judicial independence, effective arrangements should set a practical goal of delivering justice to ordinary citizens within a maximum of three months.'],
  ['देश के प्रत्येक नागरिक, सामाजिक संगठन, अधिवक्ता, शिक्षक, युवा, महिला, बुद्धिजीवी और जनप्रतिनिधि से भी अपील है कि वे सत्य, न्याय, संविधान और विधि के शासन को मजबूत करने में सक्रिय भूमिका निभाएँ।', 'Every citizen, social organization, lawyer, teacher, young person, woman, intellectual, and public representative is also urged to play an active role in strengthening truth, justice, the Constitution, and the rule of law.'],
  ['न्यायपूर्ण समाज के निर्माण में', 'Join in building a just society'],
  ['साथ चलें', 'Let us work together'],
  ['हम किसी व्यक्ति, संस्था अथवा न्यायिक व्यवस्था के विरुद्ध नहीं, बल्कि उसे अधिक सक्षम, सरल, पारदर्शी, निष्पक्ष और समयबद्ध बनाने के पक्षधर हैं। हमारा उद्देश्य न्यायपालिका की स्वतंत्रता सुरक्षित रखते हुए आम नागरिक की न्याय तक पहुँच सुगम करना है।', 'We do not oppose any person, institution, or the justice system. We support making it more capable, accessible, transparent, impartial, and timely. Our aim is to make justice easier to access for ordinary citizens while protecting judicial independence.'],
  ['न्याय में विलंब केवल एक व्यक्ति की समस्या नहीं, पूरे समाज और राष्ट्र की प्रगति से जुड़ा विषय है। आइए, ऐसा भारत बनाने का संकल्प लें जहाँ किसी निर्दोष को वर्षों तक प्रतीक्षा न करनी पड़े, कोई पीड़ित न्याय से वंचित न रहे और हर नागरिक को सम्मानपूर्वक, निष्पक्ष एवं समयबद्ध न्याय मिले।', 'Delay in justice is not one person’s problem; it affects the progress of society and the nation. Let us resolve to build an India where no innocent person must wait for years, no victim is denied justice, and every citizen receives justice with dignity, fairness, and timeliness.'],
  ['“न्याय में देरी, अन्याय को बढ़ावा देती है; समयबद्ध न्याय, राष्ट्र को मजबूत बनाता है।”', '“Delay in justice encourages injustice; timely justice strengthens the nation.”'],
  ['हमारी मांग', 'Our demand'],
  ['देश की जनता को अधिकतम तीन महीने में न्याय मिले।', 'People should receive justice within a maximum of three months.'],
  ['हमारा संकल्प', 'Our commitment'],
  ['सत्य बोलेंगे, कानून का सम्मान करेंगे, न्यायालयों का सहयोग करेंगे और न्यायपूर्ण समाज के निर्माण में भूमिका निभाएँगे।', 'We will speak the truth, respect the law, cooperate with the courts, and help build a just society.'],
  ['संगठन · संस्कार · सेवा · सुरक्षा · न्याय', 'Organization · Values · Service · Security · Justice'],
  ['न्याय, धर्म, संस्कृति और सामाजिक उत्तरदायित्व के प्रति समर्पित राष्ट्रीय संगठन', 'A national organization committed to justice, dharma, culture, and social responsibility'],
  ['सदस्यता सत्यापन', 'Membership verification'],
  ['सत्यापन सेवा अस्थायी रूप से उपलब्ध नहीं', 'Verification service is temporarily unavailable'],
  ['कृपया कुछ समय बाद दोबारा प्रयास करें।', 'Please try again later.'],
  ['यह QR Code मान्य नहीं है', 'This QR code is invalid'],
  ['अमान्य · Invalid', 'Invalid'],
  ['दिए गए पहचान token से कोई जारी सदस्यता कार्ड नहीं मिला।', 'No issued membership card was found for the provided verification token.'],
  ['सदस्य का नाम', 'Member name'],
  ['सदस्यता संख्या', 'Membership number'],
  ['पदनाम', 'Designation'],
  ['संगठन इकाई', 'Organizational unit'],
  ['स्थिति', 'Status'],
  ['वैधता', 'Valid until'],
  ['यह पृष्ठ कार्ड की वर्तमान स्थिति दिखाता है। QR Code में व्यक्तिगत जानकारी शामिल नहीं है।', 'This page shows the card’s current status. The QR code does not contain personal information.'],
  ['सक्रिय', 'Active'],
  ['निलंबित', 'Suspended'],
  ['निष्क्रिय', 'Inactive'],
  ['अमान्य', 'Invalid'],
  ['न्यायालय में सत्य और सही तथ्य प्रस्तुत करें।', 'Present truthful and accurate facts in court.'],
  ['झूठी शिकायत, फर्जी दस्तावेज और झूठे साक्ष्य से दूर रहें।', 'Avoid false complaints, forged documents, and false evidence.'],
  ['न्यायालय द्वारा बुलाए जाने पर गवाह के रूप में समय पर उपस्थित हों।', 'Appear on time as a witness when summoned by a court.'],
  ['न्यायिक प्रक्रिया में अनावश्यक विलंब उत्पन्न न करें।', 'Do not cause unnecessary delay in judicial proceedings.'],
  ['कानून और न्यायालय के आदेशों का सम्मान करें।', 'Respect the law and court orders.'],
  ['किसी निर्दोष व्यक्ति को झूठे मुकदमे में फँसाने का प्रयास न करें।', 'Do not try to frame an innocent person in a false case.'],
  ['पीड़ित और जरूरतमंद व्यक्तियों को विधिक सहायता के बारे में जागरूक करें।', 'Inform victims and people in need about legal aid.'],
  ['भ्रष्टाचार, दबाव, धमकी और अनुचित प्रभाव से न्यायिक प्रक्रिया को प्रभावित करने का विरोध करें।', 'Oppose attempts to influence judicial proceedings through corruption, pressure, threats, or improper influence.'],
  ['जहाँ कानून अनुमति देता है, आपसी विवादों में मध्यस्थता और वैकल्पिक विवाद समाधान अपनाएँ।', 'Where permitted by law, use mediation and alternative dispute resolution for mutual disputes.'],
  ['न्यायालयों और न्यायिक संस्थाओं के प्रति सम्मान एवं विश्वास बनाए रखें।', 'Maintain respect and trust in courts and judicial institutions.'],
  ['सामान्य और उपयुक्त मामलों के निस्तारण के लिए अधिकतम तीन महीने का लक्ष्य निर्धारित हो।', 'Set a target of up to three months for resolving ordinary and suitable cases.'],
  ['अनावश्यक स्थगन और बार-बार तारीख देने की प्रवृत्ति पर प्रभावी नियंत्रण हो।', 'Effectively control unnecessary adjournments and repeated hearing dates.'],
  ['न्यायाधीशों और आवश्यक न्यायिक कर्मचारियों के रिक्त पद समय पर भरे जाएँ।', 'Fill vacancies for judges and essential judicial staff on time.'],
  ['न्यायालयों में आधुनिक तकनीक और डिजिटल सुविधाओं का विस्तार हो।', 'Expand modern technology and digital facilities in courts.'],
  ['गवाहों की सुरक्षा और समय पर उपस्थिति सुनिश्चित हो।', 'Ensure witness safety and timely attendance.'],
  ['गरीब, कमजोर और जरूरतमंद नागरिकों को निःशुल्क विधिक सहायता मिले।', 'Provide free legal aid to poor, vulnerable, and needy citizens.'],
  ['छोटे मामलों, पारिवारिक विवादों तथा उपयुक्त दीवानी और आपराधिक मामलों के लिए प्रभावी त्वरित निस्तारण विकसित हो।', 'Develop effective fast-track resolution for minor cases, family disputes, and suitable civil and criminal cases.'],
  ['मामले की प्रकृति, कानूनी प्रक्रिया और न्याय के हित को ध्यान में रखकर समयबद्ध सुनवाई हो।', 'Conduct timely hearings, taking into account the nature of the case, legal procedure, and the interests of justice.'],
  ['सरकारी कार्यालयों में भ्रष्टाचार और अनावश्यक देरी पर नियंत्रण।', 'Control corruption and unnecessary delays in government offices.'],
  ['भूमि और संपत्ति विवादों का शीघ्र समाधान।', 'Resolve land and property disputes promptly.'],
  ['महिलाओं, बच्चों और कमजोर वर्गों को समय पर न्याय।', 'Timely justice for women, children, and vulnerable groups.'],
  ['उपभोक्ता ठगी और आर्थिक शोषण के मामलों में प्रभावी कार्रवाई।', 'Effective action in cases of consumer fraud and financial exploitation.'],
  ['सरकारी कर्मचारियों की जवाबदेही में वृद्धि।', 'Increase accountability of government employees.'],
  ['अपराध पीड़ितों को समय पर न्याय और राहत।', 'Timely justice and relief for crime victims.'],
  ['आम नागरिकों के धन, समय और मानसिक शांति की रक्षा।', 'Protect ordinary citizens’ money, time, and peace of mind.'],
  ['सामाजिक सद्भाव, आर्थिक विकास और राष्ट्रीय विश्वास को मजबूती।', 'Strengthen social harmony, economic development, and national trust.'],
  ['अनुच्छेद 14', 'Article 14'],
  ['अनुच्छेद 21', 'Article 21'],
  ['अनुच्छेद 39A', 'Article 39A'],
  ['अनुच्छेद 50', 'Article 50'],
  ['अनुच्छेद 51A', 'Article 51A'],
  ['अनुच्छेद 141', 'Article 141'],
  ['अनुच्छेद 144', 'Article 144'],
  ['01 · संवैधानिक आधार', '01 · Constitutional foundation'],
  ['02 · जनसहभागिता', '02 · Public participation'],
  ['03 · समिति की मांग', '03 · The Samiti’s demand'],
  ['04 · अपेक्षित लाभ', '04 · Expected benefits'],
  ['05 · समिति की अपील', '05 · The Samiti’s appeal'],
  ['06 · हमारा राष्ट्रीय संकल्प', '06 · Our national commitment'],
  ['विवरण देखें', 'View details'],
  ['रिपोर्ट खोलें', 'Open report'],
  ['दस्तावेज़ खोलें', 'Open document'],
  ['यह परिचय project की मौजूदा संगठन संरचना से ली गई है। वास्तविक इकाई/पदाधिकारी अलग से अधिकृत होने पर प्रकाशित होंगे।', 'This overview is based on the project’s current organizational structure. Actual units and office bearers will be published once separately authorized.'],
  ['यह वेबसाइट केवल समिति द्वारा CMS में प्रकाशित और उपलब्ध जानकारी प्रदर्शित करती है।', 'This website displays only information published and made available by the Samiti through its CMS.'],
  ['समिति से जुड़ा परिचय', 'About the Samiti'], ['स्वीकृत सदस्य सूची', 'Approved members'],
  ['यहाँ केवल अंतिम रूप से स्वीकृत सदस्यों का क्रमांक, पासपोर्ट साइज फ़ोटो, नाम और पदनाम दिखाया जाता है। ऊपर से राज्य, जिला, ब्लॉक/तहसील, मंडल या पदनाम चुनकर सूची देख सकते हैं।', 'This directory shows only members with final approval, including their serial number, passport-size photo, name, and designation. Use the filters above to browse by state, district, block/tehsil, division, or designation.'],
  ['सदस्य सूची उपलब्ध नहीं है', 'The members directory is unavailable'], ['स्वीकृत सदस्य रिकॉर्ड उपलब्ध होने पर सूची यहाँ दिखाई देगी।', 'The directory will appear here when approved member records are available.'],
  ['किसी सदस्य की सार्वजनिक फोटो सहमति वापस लेने या सूची में सुधार के लिए समिति से संपर्क करें।', 'Contact the Samiti to withdraw consent for a member’s public photo or to request a directory correction.'],
  ['क्षेत्र और श्रेणी के अनुसार फ़िल्टर करें', 'Filter by area and category'], ['राज्य', 'State'], ['सभी राज्य', 'All states'], ['जिला', 'District'], ['सभी जिला', 'All districts'],
  ['ब्लॉक / तहसील', 'Block / Tehsil'], ['सभी ब्लॉक / तहसील', 'All blocks / tehsils'], ['इकाई / मंडल', 'Unit / division'], ['सभी इकाइयाँ / मंडल', 'All units / divisions'],
  ['पदनाम / श्रेणी', 'Designation / category'], ['सभी पदनाम व सदस्य', 'All designations and members'], ['समिति सदस्य (साधारण सदस्य)', 'Samiti member (general member)'],
  ['उम्मीदवार / सदस्य', 'Applicants / members'], ['कुल', 'Total'], ['में से', 'of'], ['सभी फ़िल्टर हटाएँ', 'Clear all filters'], ['क्रमांक', 'Serial number'],
  ['समिति सदस्य', 'Samiti member'], ['चयनित क्षेत्र में सदस्य उपलब्ध नहीं हैं', 'No members found in the selected area'],
  ['अन्य राज्य, जिला, ब्लॉक या पदनाम चुनकर देखें।', 'Try selecting another state, district, block, or designation.'],
  ['ग्यारह स्तरों का', 'Eleven-level'], ['संगठनात्मक ढाँचा', 'organizational framework'], ['स्तर', 'Level'], ['ध्येय', 'Mission'], ['दृष्टि', 'Vision'],
  ['संरक्षण और', 'Preservation and'], ['जनकल्याण और', 'Public welfare and'], ['सामाजिक सद्भाव', 'social harmony'],
  ['समाचार एवं घोषणाएँ', 'News and announcements'], ['सूचनाएँ', 'Notices'], ['प्रकाशित सामग्री उपलब्ध नहीं', 'No published content available'],
  ['अधिकृत जानकारी उपलब्ध होने पर वह यहाँ दिखाई देगी।', 'Authorized information will appear here when available.'],
  ['अभी कोई समाचार प्रकाशित नहीं है। नई आधिकारिक जानकारी उपलब्ध होने पर यहीं दिखाई देगी।', 'No news has been published yet. New official information will appear here when available.'],
  ['सदस्य सेवाएँ', 'Member services'], ['समिति प्रबंधन पोर्टल', 'Samiti management portal'], ['सुरक्षित सत्र', 'Secure session'],
] as [string, string][]);

const reverseTranslations = new Map(Object.entries(translations).map(([hi, en]) => [en, hi]));
const languageStorageKey = 'abvds-website-language';
const translatedTextNodes = new WeakMap<Text, { source: string; rendered: string }>();

type LanguageContextValue = { language: WebsiteLanguage; setLanguage: (language: WebsiteLanguage) => void };
const LanguageContext = createContext<LanguageContextValue | null>(null);

function translateTextNode(node: Text, language: WebsiteLanguage) {
  const current = node.nodeValue || '';
  if (node.parentElement?.closest('[data-hi][data-en],script,style,noscript,textarea,input,select,option')) return;
  const previous = translatedTextNodes.get(node);
  const source = previous && current === previous.rendered ? previous.source : current;
  const trimmed = source.trim();
  if (!trimmed) return;
  const translated = language === 'en' ? (translations[trimmed] || trimmed) : (reverseTranslations.get(trimmed) || trimmed);
  const rendered = source.replace(trimmed, translated);
  translatedTextNodes.set(node, { source, rendered });
  if (current !== rendered) node.nodeValue = rendered;
}

function translateAttributes(root: ParentNode, language: WebsiteLanguage) {
  const elements = [...root.querySelectorAll<HTMLElement>('[placeholder], [title], [aria-label]')];
  if (root instanceof HTMLElement && root.matches('[placeholder], [title], [aria-label]')) elements.unshift(root);
  elements.forEach((element) => {
    for (const attribute of ['placeholder', 'title', 'aria-label']) {
      const value = element.getAttribute(attribute);
      if (!value) continue;
      const next = language === 'en' ? (translations[value] || value) : (reverseTranslations.get(value) || value);
      if (next !== value) element.setAttribute(attribute, next);
    }
  });
  const images = [...root.querySelectorAll<HTMLImageElement>('img[alt]')];
  if (root instanceof HTMLImageElement && root.hasAttribute('alt')) images.unshift(root);
  images.forEach((element) => {
    const value = element.alt;
    const next = language === 'en' ? (translations[value] || value) : (reverseTranslations.get(value) || value);
    if (next !== value) element.alt = next;
  });
}

function applyBilingualElement(element: HTMLElement, language: WebsiteLanguage) {
  const text = language === 'en' ? element.dataset.en : element.dataset.hi;
  if (text !== undefined && element.textContent !== text) element.textContent = text;
}

function applyLanguage(language: WebsiteLanguage) {
  document.documentElement.lang = language;
  document.documentElement.dataset.websiteLanguage = language;
  document.querySelectorAll<HTMLElement>('[data-hi][data-en]').forEach((element) => applyBilingualElement(element, language));
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) translateTextNode(node as Text, language);
  translateAttributes(document, language);
}

function translateAddedNode(node: Node, language: WebsiteLanguage) {
  if (node instanceof HTMLElement && node.matches('[data-hi][data-en]')) {
    applyBilingualElement(node, language);
    return;
  }
  if (node instanceof HTMLElement) {
    node.querySelectorAll<HTMLElement>('[data-hi][data-en]').forEach((element) => applyBilingualElement(element, language));
  }
  if (node.nodeType === Node.TEXT_NODE) translateTextNode(node as Text, language);
  else {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let textNode: Node | null;
    while ((textNode = walker.nextNode())) translateTextNode(textNode as Text, language);
  }
  if (node instanceof HTMLElement) translateAttributes(node, language);
}

export function WebsiteLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<WebsiteLanguage>('hi');
  useEffect(() => {
    const saved = localStorage.getItem(languageStorageKey);
    const initial: WebsiteLanguage = saved === 'en' ? 'en' : 'hi';
    setLanguageState(initial);
    applyLanguage(initial);
    const observer = new MutationObserver((records) => {
      const activeLanguage = document.documentElement.dataset.websiteLanguage === 'en' ? 'en' : 'hi';
      records.forEach((record) => {
        if (record.type === 'characterData' && record.target instanceof Text) translateTextNode(record.target, activeLanguage);
        record.addedNodes.forEach((node) => translateAddedNode(node, activeLanguage));
      });
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const setLanguage = useCallback((next: WebsiteLanguage) => {
    localStorage.setItem(languageStorageKey, next);
    setLanguageState(next);
    applyLanguage(next);
  }, []);
  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useWebsiteLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useWebsiteLanguage must be used within WebsiteLanguageProvider');
  return value;
}

export function LanguageSwitcher() {
  const { language, setLanguage } = useWebsiteLanguage();
  return <div className="language-switcher" role="group" aria-label="Choose website language">
    <button type="button" onClick={() => setLanguage('hi')} aria-pressed={language === 'hi'}>हिंदी</button>
    <button type="button" onClick={() => setLanguage('en')} aria-pressed={language === 'en'} lang="en">English</button>
  </div>;
}

export function BilingualText({ hi, en, as = 'span', className }: { hi: string; en: string; as?: 'span' | 'p' | 'h1' | 'h2' | 'h3' | 'small'; className?: string }) {
  const Tag = as;
  return <Tag className={className} data-hi={hi} data-en={en}>{hi}</Tag>;
}
