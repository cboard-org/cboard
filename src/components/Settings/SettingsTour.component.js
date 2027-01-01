import React, { useState } from 'react';
import Typography from '@material-ui/core/Typography';
import useMediaQuery from '@material-ui/core/useMediaQuery';
import { useTheme } from '@material-ui/core/styles';
import PropTypes from 'prop-types';
import Joyride, { STATUS } from 'react-joyride';
import messages from './Settings.messages';
import { FormattedMessage, intlShape } from 'react-intl';
import { Swiper, SwiperSlide } from 'swiper/react';
import SwiperCore, { Navigation, Pagination, Autoplay } from 'swiper/core';
import 'swiper/swiper.min.css';
import 'swiper/components/navigation/navigation.min.css';
import 'swiper/components/pagination/pagination.min.css';

import './Settings.css';
import { isCordova } from '../../cordova-util';
import { useJoyrideStyles } from '../UI/Joyride/joyrideStyles';

SwiperCore.use([Navigation, Pagination, Autoplay]);

const propTypes = {
  isSettingsTourEnabled: PropTypes.bool.isRequired,
  disableTour: PropTypes.func.isRequired,
  intl: intlShape.isRequired
};

const imgFolderPath = '../../../images/tour/settingsTour/';
let settingsTourImages = {
  display: [
    {
      src: imgFolderPath + 'elementsSize.png',
      description: messages.uiSizeDescrip,
      title: messages.uiSizeTitle
    },
    {
      src: imgFolderPath + 'fontSize.png',
      description: messages.fontSizeDescrip,
      title: messages.fontSizeTitle
    },
    {
      src: imgFolderPath + 'hideTheOutputBarOpt.png',
      description: messages.hideOutputBarDescrip,
      title: messages.hideOutputBarTitle
    },
    {
      src: imgFolderPath + 'labelPosition.png',
      description: messages.labelPositionDescrip,
      title: messages.labelPositionTitle
    },
    {
      src: imgFolderPath + 'enableDarkThemeOpt.png',
      description: messages.enableDarkThemeDescrip,
      title: messages.enableDarkThemeTitle
    }
  ],
  scanning: [
    {
      src: imgFolderPath + 'enableScanning2.gif',
      description: messages.enableScanningDescrip,
      title: messages.enableScanningTitle
    }
  ],
  navigation: [
    {
      src: imgFolderPath + 'enableContextAwareBackButton.png',
      description: messages.enableContextAwareBackButtonDescrip,
      title: messages.enableContextAwareBackButtonTitle
    },
    {
      src: imgFolderPath + 'showSharePhraseButton.png',
      description: messages.showSharePhraseButtonDescrip,
      title: messages.showSharePhraseButtonTitle
    },
    {
      src: imgFolderPath + 'removeSymbolsFromTheOutputBar.png',
      description: messages.removeSymbolsFromTheOutputBarDescrip,
      title: messages.removeSymbolsFromTheOutputBarTitle
    },
    {
      src: imgFolderPath + 'folderVocalization.png',
      description: messages.folderVocalizationDescrip,
      title: messages.folderVocalizationTitle
    }
  ]
};

function SettingsTour({ intl, disableTour, isSettingsTourEnabled }) {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const { palette, typography } = useTheme();
  const action = {
    fontSize: typography.body1.fontSize,
    lineHeight: typography.body1.lineHeight,
    minHeight: 44
  };
  const joyRideStyles = useJoyrideStyles({
    tooltip: {
      maxWidth: 'calc(100vw - 32px)',
      maxHeight: 'calc(100vh - 32px)',
      display: 'flex',
      flexDirection: 'column'
    },
    tooltipContainer: { overflowY: 'auto' },
    tooltipContent: {
      padding: '8px',
      ...typography.body1,
      overflowWrap: 'anywhere'
    },
    tooltipFooter: { flexWrap: 'wrap', gap: 8 },
    buttonNext: {
      backgroundColor:
        palette.type === 'dark' ? palette.primary.dark : palette.primary.main,
      ...action,
      padding: '8px 20px'
    },
    buttonBack: { ...action, color: palette.primary.main },
    buttonSkip: action
  });
  const [tooltipSwiperText, setTooltipSwiperText] = useState({
    title: '',
    description: ''
  });

  const handleOnSlideChange = (sectionEnabled, index) => {
    for (const section in settingsTourImages) {
      if (section === sectionEnabled) {
        setTooltipSwiperText({
          title: (
            <FormattedMessage
              {...settingsTourImages[sectionEnabled][index].title}
            />
          ),
          description: (
            <FormattedMessage
              {...settingsTourImages[sectionEnabled][index].description}
            />
          )
        });
      }
    }
  };

  let settingsTourSteps = [
    {
      target: 'body',
      placement: 'center',
      hideCloseButton: true,
      content: (
        <div className="SettingsTour__intro">
          <Typography component="h2" variant="h6">
            <FormattedMessage {...messages.walkthroughSettings} />
          </Typography>
          <Typography>
            <FormattedMessage {...messages.walkthroughSettingsDesc} />
          </Typography>
        </div>
      )
    },
    {
      hideCloseButton: true,
      target: '#Language',
      content: (
        <div>
          <FormattedMessage {...messages.walkthroughLanguage} />
        </div>
      )
    },
    {
      hideCloseButton: true,
      target: '#Speech',
      content: (
        <div>
          <FormattedMessage {...messages.walkthroughSpeech} />
        </div>
      )
    },
    {
      hideCloseButton: true,
      target: '#Export',
      content: (
        <div>
          <FormattedMessage {...messages.walkthroughExport} />
        </div>
      )
    },
    {
      hideCloseButton: true,
      target: '#Import',
      content: (
        <div>
          <FormattedMessage {...messages.walkthroughImport} />
        </div>
      )
    },
    {
      hideCloseButton: true,
      target: '#Display',
      content: (
        <div className="Settings__Tour__Step__Swiper__Container">
          <Typography component="h2" variant="h6">
            {tooltipSwiperText.title}
          </Typography>
          <Swiper
            navigation={true}
            pagination={true}
            autoplay={
              !reduceMotion && {
                delay: 4000,
                disableOnInteraction: true
              }
            }
            className="mySwiper"
            onSlideChange={(swiper) => {
              handleOnSlideChange('display', swiper.realIndex);
            }}
            onInit={(swiper) => {
              handleOnSlideChange('display', swiper.realIndex);
            }}
          >
            {settingsTourImages.display.map((imgData, inx) => (
              <SwiperSlide key={`slide-${inx}`}>
                <div className="swiperSlideContentContainer">
                  <img
                    src={imgData.src}
                    alt={intl.formatMessage(imgData.title)}
                    key={intl.formatMessage(imgData.title)}
                  />
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
          <div>{tooltipSwiperText.description}</div>
        </div>
      )
    },
    {
      hideCloseButton: true,
      target: '#Scanning',
      content: (
        <div>
          <Typography component="h2" variant="h6">
            {tooltipSwiperText.title}
          </Typography>
          <Swiper
            watchOverflow={true}
            onSlideChange={(swiper) => {
              handleOnSlideChange('scanning', swiper.realIndex);
            }}
            onInit={(swiper) => {
              handleOnSlideChange('scanning', swiper.realIndex);
            }}
          >
            {settingsTourImages.scanning.map((imgData, inx) => (
              <SwiperSlide key={intl.formatMessage(imgData.title)}>
                <div className="swiperSlideContentContainer Settings__Tour__Scanning__Img">
                  <img
                    style={{ height: '100% ' }}
                    src={imgData.src}
                    alt={intl.formatMessage(imgData.title)}
                    key={intl.formatMessage(imgData.title)}
                  />
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
          <div className="Settings_Tour_Description_Scanning">
            {tooltipSwiperText.description}
          </div>
        </div>
      )
    },
    {
      hideCloseButton: true,
      target: '#Navigation',
      content: (
        <div className="Settings__Tour__Step__Swiper__Container">
          <Typography component="h2" variant="h6">
            {tooltipSwiperText.title}
          </Typography>
          <Swiper
            navigation={true}
            pagination={true}
            autoplay={
              !reduceMotion && {
                delay: 2500,
                disableOnInteraction: true
              }
            }
            className="mySwiper"
            onSlideChange={(swiper) => {
              handleOnSlideChange('navigation', swiper.realIndex);
            }}
            onInit={(swiper) => {
              handleOnSlideChange('navigation', swiper.realIndex);
            }}
          >
            {settingsTourImages.navigation.map((imgData, inx) => (
              <SwiperSlide key={intl.formatMessage(imgData.title)}>
                <div className="swiperSlideContentContainer">
                  <img
                    src={imgData.src}
                    alt={intl.formatMessage(imgData.title)}
                    key={intl.formatMessage(imgData.title)}
                  />
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
          <div>{tooltipSwiperText.description}</div>
        </div>
      )
    }
  ];

  const formatImgForCordova = () => {
    for (const section in settingsTourImages) {
      settingsTourImages[section].forEach((img, indx) => {
        const src = img.src;
        const searchTerm = '/images';
        const indexOfFirst = src.indexOf(searchTerm);
        const tableOfContents = src.substring(0, indexOfFirst - 1);
        const srcCva = src.replace(tableOfContents, '');
        console.log(srcCva);
        settingsTourImages[section][indx].src = srcCva;
      });
    }
  };

  if (isCordova()) formatImgForCordova();

  return (
    <div>
      <Joyride
        callback={(data) => {
          const { status } = data;
          if ([STATUS.FINISHED, STATUS.SKIPPED].includes(status)) {
            disableTour({ isSettingsTourEnabled: false });
          }
        }}
        steps={settingsTourSteps}
        continuous={true}
        showSkipButton={true}
        showProgress={false}
        disableOverlayClose={true}
        run={isSettingsTourEnabled}
        scrollOffset={500}
        spotlightPadding={4}
        styles={joyRideStyles}
        scrollDuration={reduceMotion ? 0 : 100}
        disableBeacon={true}
        locale={{
          last: intl.formatMessage(messages.walkthroughEndTour),
          skip: intl.formatMessage(messages.walkthroughCloseTour),
          next: intl.formatMessage(messages.walkthroughNext),
          back: intl.formatMessage(messages.walkthroughBack)
        }}
      />
    </div>
  );
}
SettingsTour.propTypes = propTypes;

export default SettingsTour;
